// Mollie Payments API (v2), alleen wat het boeken nodig heeft. De sleutel komt uit de Edge Function secrets.
// Docs (gelezen 2-12-2026): docs.mollie.com/reference/create-payment, /docs/webhooks, /docs/handling-payment-status.
// Nooit loggen met persoonsgegevens of de sleutel.

export const MOLLIE_ID_RE = /^tr_[A-Za-z0-9]{4,40}$/;
const SLEUTEL_RE = /^(test|live)_[A-Za-z0-9]{20,}$/;
const BEDRAG_RE = /^\d{1,7}\.\d{2}$/;

export type MollieConfig = {
  apiKey: string;
  apiUrl: string;
  /** Betaalmethode bij Mollie. Standaard alleen iDEAL; overboeking duurt dagen en past niet bij een vastgehouden plek. */
  methode: string;
};

export function leesMollieConfig(env: (k: string) => string | undefined): MollieConfig | null {
  const apiKey = env("MOLLIE_API_KEY");
  if (!apiKey || !SLEUTEL_RE.test(apiKey)) return null;
  const methode = env("MOLLIE_METHODE") || "ideal";
  if (!/^[a-z]{2,20}$/.test(methode)) return null;
  return { apiKey, apiUrl: (env("MOLLIE_API_URL") || "https://api.mollie.com/v2").replace(/\/$/, ""), methode };
}

/** 3500 cent wordt "35.00". Mollie wil het bedrag als tekst met precies twee decimalen. */
export function centNaarMollie(cent: number): string {
  if (!Number.isInteger(cent) || cent < 0 || cent > 99_999_999) throw new Error("ongeldig bedrag");
  return `${Math.floor(cent / 100)}.${String(cent % 100).padStart(2, "0")}`;
}

/** {currency: "EUR", value: "35.00"} wordt 3500. Alles wat geen euro of geen geldig bedrag is, wordt null. */
export function mollieNaarCent(bedrag: unknown): number | null {
  if (!bedrag || typeof bedrag !== "object") return null;
  const { currency, value } = bedrag as { currency?: unknown; value?: unknown };
  if (currency !== "EUR" || typeof value !== "string" || !BEDRAG_RE.test(value)) return null;
  const [heel, deel] = value.split(".");
  return Number(heel) * 100 + Number(deel);
}

export type Uitkomst = "betaald" | "mislukt" | "afgebroken" | "verlopen" | "teruggeboekt";

/**
 * Vertaalt een betaling zoals Mollie die teruggeeft naar onze uitkomst. Null betekent dat er (nog) niets te doen is:
 * open, pending en authorized zijn geen eindstatus. Een chargeback laat de status op paid staan en zet
 * amountChargedBack; dat wordt "teruggeboekt".
 */
export function uitkomstVoor(betaling: { status?: unknown; amountChargedBack?: unknown }): Uitkomst | null {
  const terug = mollieNaarCent(betaling.amountChargedBack);
  if (terug !== null && terug > 0) return "teruggeboekt";
  switch (betaling.status) {
    case "paid":
      return "betaald";
    case "failed":
      return "mislukt";
    case "canceled":
      return "afgebroken";
    case "expired":
      return "verlopen";
    default:
      return null;
  }
}

export type BetaalVerzoek = {
  bedragCent: number;
  omschrijving: string;
  betalingId: string;
  siteUrl: string;
  webhookUrl: string;
  methode: string;
};

/** De body voor POST /v2/payments. Bevat geen persoonsgegevens: alleen bedrag, lesnaam en ons betaal-id. */
export function betaalVerzoekBody(v: BetaalVerzoek): Record<string, unknown> {
  return {
    amount: { currency: "EUR", value: centNaarMollie(v.bedragCent) },
    description: `Naald&Raad, ${v.omschrijving}`.slice(0, 255),
    redirectUrl: `${v.siteUrl.replace(/\/$/, "")}/boeken/betalen/${v.betalingId}`,
    webhookUrl: v.webhookUrl,
    method: v.methode,
    locale: "nl_NL",
    metadata: { betaling_id: v.betalingId },
  };
}

type Fetcher = typeof fetch;

function kop(cfg: MollieConfig): Record<string, string> {
  return { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json", Accept: "application/json" };
}

/** Maakt de betaling aan. Geeft het Mollie-id en de betaallink, of null als het niet lukte. */
export async function maakMollieBetaling(
  cfg: MollieConfig,
  body: Record<string, unknown>,
  idempotencyKey: string,
  fetcher: Fetcher = fetch,
): Promise<{ id: string; checkoutUrl: string } | null> {
  try {
    const res = await fetcher(`${cfg.apiUrl}/payments`, {
      method: "POST",
      // Niet bevestigd in de docs of Mollie deze kop gebruikt; zonder effect als Mollie hem negeert.
      headers: { ...kop(cfg), "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    const data = await res.json();
    const id = data?.id;
    const checkoutUrl = data?._links?.checkout?.href;
    if (typeof id !== "string" || !MOLLIE_ID_RE.test(id)) return null;
    if (typeof checkoutUrl !== "string" || !/^https:\/\/\S+$/.test(checkoutUrl) || checkoutUrl.length > 500) return null;
    return { id, checkoutUrl };
  } catch {
    return null;
  }
}

export type OpgehaaldeBetaling =
  | { soort: "gevonden"; betaling: { id: string; status?: unknown; amount?: unknown; amountChargedBack?: unknown } }
  | { soort: "onbekend" }
  | { soort: "storing" };

/** Haalt de betaling op bij Mollie. "onbekend" bij 404, "storing" bij elke andere fout (dan later opnieuw proberen). */
export async function haalMollieBetaling(cfg: MollieConfig, id: string, fetcher: Fetcher = fetch): Promise<OpgehaaldeBetaling> {
  if (!MOLLIE_ID_RE.test(id)) return { soort: "onbekend" };
  try {
    const res = await fetcher(`${cfg.apiUrl}/payments/${id}`, { headers: kop(cfg), signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) {
      await res.body?.cancel();
      return { soort: "onbekend" };
    }
    if (!res.ok) {
      await res.body?.cancel();
      return { soort: "storing" };
    }
    const data = await res.json();
    if (data?.id !== id) return { soort: "storing" };
    return { soort: "gevonden", betaling: data };
  } catch {
    return { soort: "storing" };
  }
}

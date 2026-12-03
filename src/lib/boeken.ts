import { BETALING_START_URL, SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

// Boeken en betalen (demo). Bezoekers praten alleen met functies in de database; die dwingen de spelregels af.
// Kale fetch in plaats van supabase-js, net als bij de lesblokken: de bibliotheek blijft in /beheer.

export type Lesmoment = {
  id: string;
  begint_op: string;
  les: string;
  doelgroep: "volwassenen" | "kinderen";
  strip_geldig: boolean;
  prijs_cent: number;
  duur_minuten: number;
  status: "gepland" | "afgezegd";
  vrij: number;
  plekken: number;
};

export type Doelgroep = "volwassenen" | "kinderen";

export type Kaartsoort = { id: string; naam: string; doelgroep: Doelgroep; strippen: number; prijs_cent: number; geldig_maanden: number };

/** Een vaste reeks lessen die je in één keer boekt en betaalt. */
export type Cursus = {
  id: string;
  naam: string;
  prijs_cent: number;
  toelichting: string;
  duur_minuten: number;
  lessen: string[];
  vrij: number;
  plekken: number;
};

export type Aanbod = {
  proefmodus: boolean;
  afzegtermijn_uren: number;
  /** Hoeveel kinderen één ouder per gratis kinderles mag aanmelden. */
  max_kinderen_per_les: number;
  kaarten: Kaartsoort[];
  cursussen: Cursus[];
  agenda: Lesmoment[];
};

/** Een gratis kinderles: alleen te boeken met een ouderaccount, per kind, zonder betaling. */
export const isGratisKinderles = (les: Pick<Lesmoment, "prijs_cent" | "doelgroep">) =>
  les.prijs_cent === 0 && les.doelgroep === "kinderen";

/** Een aanmelding van een kind voor een gratis les, zoals de ouder die ziet. */
export type Kinderaanmelding = {
  boeking_id: string;
  lesmoment_id: string;
  les: string;
  begint_op: string;
  duur_minuten: number;
  kind: string;
  kind_id: string;
  les_status: "gepland" | "afgezegd";
};

export type Betaling = {
  id: string;
  soort: "losse_les" | "strippenkaart" | "cursus";
  bedrag_cent: number;
  status: "open" | "betaald" | "mislukt" | "afgebroken" | "verlopen" | "betaald_na_verlopen" | "teruggeboekt";
  verloopt_op: string;
  /** Betaallink van Mollie, alleen zolang de betaling openstaat. */
  checkout_url: string | null;
  omschrijving: string;
  les_begint_op: string | null;
  aantal_lessen: number | null;
  proefmodus: boolean;
  toegangscode: string | null;
};

export type MijnKaart = {
  id: string;
  naam: string;
  doelgroep: Doelgroep;
  strippen_totaal: number;
  saldo: number;
  gekocht_op: string;
  geldig_tot: string;
  verlopen: boolean;
};

export type MijnBoeking = {
  id: string;
  lesmoment_id: string;
  les: string;
  doelgroep: Doelgroep;
  prijs_cent: number;
  begint_op: string;
  duur_minuten: number;
  status: "geboekt" | "afgezegd" | "te_laat_afgezegd" | "niet_gekomen" | "les_afgezegd";
  betaalwijze: "strip" | "los" | "cursus";
  kosteloos_tot: string;
  kan_kosteloos: boolean;
  kan_afzeggen: boolean;
};

export type Overzicht = { voornaam: string; afzegtermijn_uren: number; kaarten: MijnKaart[]; boekingen: MijnBoeking[] };

/** Een spelregel die de database weigert. `code` is vast, `message` is een zin voor de bezoeker. */
export class BoekFout extends Error {
  code: string;
  constructor(code: string, bericht: string) {
    super(bericht);
    this.code = code;
  }
}

const ALGEMEEN = "Er ging iets mis. Probeer het zo nog een keer.";

export async function rpc<T>(functie: string, args: Record<string, unknown> = {}, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${functie}`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token ?? SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(args),
    });
  } catch {
    throw new BoekFout("netwerk", "Geen verbinding. Kijk of je internet hebt en probeer het opnieuw.");
  }
  if (res.ok) return (res.status === 204 ? null : await res.json()) as T;
  const fout = (await res.json().catch(() => null)) as { code?: string; message?: string; details?: string } | null;
  // Spelregelfouten komen als P0001 met de code in "details" en de zin in "message".
  if (fout?.code === "P0001" && fout.details && fout.message) throw new BoekFout(fout.details, fout.message);
  throw new BoekFout("onbekend", ALGEMEEN);
}

export const haalAanbod = () => rpc<Aanbod>("boek_aanbod");
export const boekLosseLes = (lesmoment: string, voornaam: string, email: string) =>
  rpc<{ betaling_id: string }>("boek_losse_les", { p_lesmoment: lesmoment, p_voornaam: voornaam, p_email: email });
export const koopKaart = (kaartsoort: string, voornaam: string, email: string) =>
  rpc<{ betaling_id: string }>("koop_strippenkaart", { p_kaartsoort: kaartsoort, p_voornaam: voornaam, p_email: email });
export const boekCursus = (cursus: string, voornaam: string, email: string) =>
  rpc<{ betaling_id: string }>("boek_cursus", { p_cursus: cursus, p_voornaam: voornaam, p_email: email });
// Gratis kinderlessen: met het token van het ingelogde ouderaccount. De database koppelt het account aan een klant.
export const boekGratisKinderen = (token: string, lesmoment: string, kinderen: string[]) =>
  rpc<{ geboekt: number }>("boek_gratis_kinderen", { p_lesmoment: lesmoment, p_kinderen: kinderen }, token);
export const haalKinderaanmeldingen = (token: string) => rpc<Kinderaanmelding[]>("mijn_kinderaanmeldingen", {}, token);
export const zegKinderaanmeldingAf = (token: string, boeking: string) =>
  rpc<null>("zeg_kinderaanmelding_af", { p_boeking: boeking }, token);

/** Soort aankoop zoals de Edge Function betaling-starten die kent. */
export type BetaalSoort = "losse_les" | "strippenkaart" | "cursus";

/**
 * Boeken en meteen een betaling bij Mollie aanmaken, via de Edge Function betaling-starten.
 * Het bedrag bepaalt de server; de browser stuurt alleen wat er gekozen is.
 * Elke fout komt terug als BoekFout met een zin voor de bezoeker.
 */
export async function startBetaling(invoer: {
  soort: BetaalSoort;
  id: string;
  voornaam: string;
  email: string;
  token: string;
  website: string;
}): Promise<{ betaling_id: string; checkout_url: string }> {
  let res: Response;
  try {
    res = await fetch(BETALING_START_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY },
      body: JSON.stringify(invoer),
    });
  } catch {
    throw new BoekFout("netwerk", "Geen verbinding. Kijk of je internet hebt en probeer het opnieuw.");
  }
  const body = (await res.json().catch(() => null)) as
    | { ok?: boolean; betaling_id?: string; checkout_url?: string; code?: string; fout?: string }
    | null;
  if (res.ok && body?.ok && body.betaling_id && body.checkout_url?.startsWith("https://")) {
    return { betaling_id: body.betaling_id, checkout_url: body.checkout_url };
  }
  throw new BoekFout(body?.code ?? `http_${res.status}`, body?.fout ?? ALGEMEEN);
}

export const bekijkBetaling = (id: string) => rpc<Betaling>("betaling_bekijken", { p_betaling: id });
export const rondProefbetalingAf = (id: string, uitkomst: "betaald" | "mislukt" | "afgebroken") =>
  rpc<{ status: Betaling["status"] }>("proef_betaling_afronden", { p_betaling: id, p_uitkomst: uitkomst });
export const haalOverzicht = (code: string) => rpc<Overzicht>("mijn_overzicht", { p_code: code });
export const boekMetStrip = (code: string, lesmoment: string) =>
  rpc<{ boeking_id: string }>("boek_met_strip", { p_code: code, p_lesmoment: lesmoment });
export const zegAf = (code: string, boeking: string) => rpc<{ op_tijd: boolean }>("zeg_boeking_af", { p_code: code, p_boeking: boeking });
export const verzet = (code: string, boeking: string, nieuw: string) =>
  rpc<{ boeking_id: string }>("verzet_boeking", { p_code: code, p_boeking: boeking, p_nieuw_lesmoment: nieuw });

// ---- Weergave: altijd Nederlandse tijd, ook als het apparaat anders staat ingesteld ----
const TZ = "Europe/Amsterdam";
const dagFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const tijdFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const datumFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
const kortFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });

export const dag = (iso: string) => dagFmt.format(new Date(iso));
export const tijd = (iso: string) => tijdFmt.format(new Date(iso));
export const datum = (iso: string) => datumFmt.format(new Date(iso));
export const dagKort = (iso: string) => kortFmt.format(new Date(iso));
export const dagEnTijd = (iso: string) => `${dag(iso)} om ${tijd(iso)}`;

export function tijdvak(iso: string, duurMinuten: number): string {
  const eind = new Date(new Date(iso).getTime() + duurMinuten * 60000).toISOString();
  return `${tijd(iso)} – ${tijd(eind)}`;
}

export function euro(cent: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cent / 100);
}

// ---- De link naar "Mijn lessen" onthouden op dit apparaat, zodat boeken met een strip één tik is ----
const SLEUTEL = "nr-mijn-code";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isCode = (s: string | undefined | null): s is string => !!s && UUID.test(s);

export function onthoudenCode(): string | null {
  try {
    const c = window.localStorage.getItem(SLEUTEL);
    return isCode(c) ? c : null;
  } catch {
    return null;
  }
}

export function onthoudCode(code: string | null) {
  try {
    if (code) window.localStorage.setItem(SLEUTEL, code);
    else window.localStorage.removeItem(SLEUTEL);
  } catch {
    /* privévenster: dan onthouden we niets */
  }
}

// Draaien: npx deno test supabase/functions/_gedeeld/mollie.test.ts
import {
  betaalVerzoekBody,
  centNaarMollie,
  haalMollieBetaling,
  leesMollieConfig,
  maakMollieBetaling,
  mollieNaarCent,
  uitkomstVoor,
} from "./mollie.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

const env = (o: Record<string, string>) => (k: string) => o[k];
const SLEUTEL = "test_abcdefghijklmnopqrstuvwxyz12";
const cfg = { apiKey: SLEUTEL, apiUrl: "https://mollie.test/v2", methode: "ideal" };

Deno.test("bedragen heen en terug", () => {
  gelijk(centNaarMollie(3500), "35.00", "35 euro");
  gelijk(centNaarMollie(18505), "185.05", "185,05");
  gelijk(centNaarMollie(7), "0.07", "7 cent");
  gelijk(mollieNaarCent({ currency: "EUR", value: "35.00" }), 3500, "terug naar cent");
  gelijk(mollieNaarCent({ currency: "EUR", value: "0.07" }), 7, "7 cent terug");
  gelijk(mollieNaarCent({ currency: "USD", value: "35.00" }), null, "geen euro");
  gelijk(mollieNaarCent({ currency: "EUR", value: "35" }), null, "zonder decimalen");
  gelijk(mollieNaarCent({ currency: "EUR", value: "-1.00" }), null, "negatief");
  gelijk(mollieNaarCent(undefined), null, "ontbreekt");
  let fout = false;
  try {
    centNaarMollie(12.5);
  } catch {
    fout = true;
  }
  gelijk(fout, true, "geen halve centen");
});

Deno.test("statussen van Mollie", () => {
  gelijk(uitkomstVoor({ status: "paid" }), "betaald", "paid");
  gelijk(uitkomstVoor({ status: "failed" }), "mislukt", "failed");
  gelijk(uitkomstVoor({ status: "canceled" }), "afgebroken", "canceled");
  gelijk(uitkomstVoor({ status: "expired" }), "verlopen", "expired");
  gelijk(uitkomstVoor({ status: "open" }), null, "open: nog niets doen");
  gelijk(uitkomstVoor({ status: "pending" }), null, "pending: nog niets doen");
  gelijk(uitkomstVoor({ status: "authorized" }), null, "authorized: nog niets doen");
  gelijk(uitkomstVoor({ status: "iets nieuws" }), null, "onbekende status: niets doen");
  gelijk(uitkomstVoor({ status: "paid", amountChargedBack: { currency: "EUR", value: "35.00" } }), "teruggeboekt", "chargeback");
  gelijk(uitkomstVoor({ status: "paid", amountChargedBack: { currency: "EUR", value: "0.00" } }), "betaald", "chargeback van nul telt niet");
});

Deno.test("configuratie", () => {
  gelijk(leesMollieConfig(env({})), null, "zonder sleutel");
  gelijk(leesMollieConfig(env({ MOLLIE_API_KEY: "geheim" })), null, "sleutel zonder test_ of live_");
  gelijk(leesMollieConfig(env({ MOLLIE_API_KEY: SLEUTEL })), { apiKey: SLEUTEL, apiUrl: "https://api.mollie.com/v2", methode: "ideal" }, "standaard");
  gelijk(leesMollieConfig(env({ MOLLIE_API_KEY: SLEUTEL, MOLLIE_METHODE: "ideal; drop" })), null, "rare methode geweigerd");
});

Deno.test("verzoek aan Mollie bevat geen persoonsgegevens", () => {
  const body = betaalVerzoekBody({
    bedragCent: 3500,
    omschrijving: "Werken aan je eigen project",
    betalingId: "11111111-1111-1111-1111-111111111111",
    siteUrl: "https://naaldenraad.nl/",
    webhookUrl: "https://x.supabase.co/functions/v1/mollie-webhook",
    methode: "ideal",
  });
  gelijk(body, {
    amount: { currency: "EUR", value: "35.00" },
    description: "Naald&Raad, Werken aan je eigen project",
    redirectUrl: "https://naaldenraad.nl/boeken/betalen/11111111-1111-1111-1111-111111111111",
    webhookUrl: "https://x.supabase.co/functions/v1/mollie-webhook",
    method: "ideal",
    locale: "nl_NL",
    metadata: { betaling_id: "11111111-1111-1111-1111-111111111111" },
  }, "body");
});

function nep(status: number, body: unknown, log: { url?: string; init?: RequestInit } = {}): typeof fetch {
  return ((url: string, init?: RequestInit) => {
    log.url = url;
    log.init = init;
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  }) as unknown as typeof fetch;
}

Deno.test("betaling aanmaken", async () => {
  const log: { url?: string; init?: RequestInit } = {};
  const goed = await maakMollieBetaling(cfg, { a: 1 }, "sleutel-1",
    nep(201, { id: "tr_Abc123", _links: { checkout: { href: "https://www.mollie.com/checkout/x" } } }, log));
  gelijk(goed, { id: "tr_Abc123", checkoutUrl: "https://www.mollie.com/checkout/x" }, "geslaagd");
  gelijk(log.url, "https://mollie.test/v2/payments", "adres");
  gelijk((log.init?.headers as Record<string, string>)["Authorization"], `Bearer ${SLEUTEL}`, "sleutel in de kop");
  gelijk(await maakMollieBetaling(cfg, {}, "k", nep(422, { detail: "fout" })), null, "Mollie weigert");
  gelijk(await maakMollieBetaling(cfg, {}, "k", nep(201, { id: "tr_Abc123", _links: { checkout: { href: "http://onveilig" } } })), null, "geen https");
  gelijk(await maakMollieBetaling(cfg, {}, "k", nep(201, { id: "iets", _links: { checkout: { href: "https://x" } } })), null, "raar id");
  const stuk = (() => Promise.reject(new Error("netwerk"))) as unknown as typeof fetch;
  gelijk(await maakMollieBetaling(cfg, {}, "k", stuk), null, "netwerkfout");
});

Deno.test("betaling ophalen", async () => {
  const gevonden = await haalMollieBetaling(cfg, "tr_Abc123", nep(200, { id: "tr_Abc123", status: "paid" }));
  gelijk(gevonden.soort, "gevonden", "gevonden");
  gelijk((await haalMollieBetaling(cfg, "tr_Abc123", nep(404, {}))).soort, "onbekend", "404");
  gelijk((await haalMollieBetaling(cfg, "tr_Abc123", nep(500, {}))).soort, "storing", "500 bij Mollie");
  gelijk((await haalMollieBetaling(cfg, "tr_Abc123", nep(200, { id: "tr_Ander1" }))).soort, "storing", "ander id terug");
  gelijk((await haalMollieBetaling(cfg, "../admin", nep(200, {}))).soort, "onbekend", "geen pad-trucs");
});

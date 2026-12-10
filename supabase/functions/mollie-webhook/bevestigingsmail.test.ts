// Draaien: npx deno test supabase/functions/mollie-webhook/bevestigingsmail.test.ts
import { leesMailConfig } from "../aanmelden/bedankmail.ts";
import { bevestigingInhoud, leesBevestiging, stuurBevestiging } from "./bevestigingsmail.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}
function bevat(s: string, deel: string, m: string) {
  if (!s.includes(deel)) throw new Error(`${m}: "${deel}" ontbreekt`);
}

const CODE = "6f1c2b3a-1111-4222-8333-944455556666";
const SITE = "https://naaldenraad.nl";
const basis = {
  nieuw_betaald: true, voornaam: "Anna", email: "anna@example.nl", toegangscode: CODE, soort: "losse_les",
  omschrijving: "Werken aan je eigen project", les_begint_op: "2027-01-14T09:00:00+00:00", aantal_lessen: null, bedrag_cent: 3500,
};
const env = (o: Record<string, string>) => (k: string) => o[k];
const cfg = leesMailConfig(env({ BREVO_API_KEY: "sleutel", MAIL_AFZENDER: "info@naaldenraad.nl", MAIL_ANTWOORD_AAN: "judith@example.com" }))!;

Deno.test("gegevens uit de database controleren", () => {
  gelijk(leesBevestiging(basis)?.toegangscode, CODE, "geldig");
  gelijk(leesBevestiging({ ...basis, toegangscode: "abc" }), null, "geen uuid");
  gelijk(leesBevestiging({ ...basis, email: "geen-adres" }), null, "geen adres");
  gelijk(leesBevestiging({ ...basis, soort: "webshop" }), null, "onbekende soort");
});

Deno.test("losse les: les, tijd in Nederlandse tijd, bedrag en eigen link", () => {
  const { onderwerp, html, tekst } = bevestigingInhoud(leesBevestiging(basis)!, SITE + "/");
  gelijk(onderwerp, "Je boeking bij Naald&Raad", "onderwerp");
  bevat(tekst, "Werken aan je eigen project op donderdag 14 januari om 10:00 geboekt", "les en tijd (UTC 9:00 is 10:00 in Nederland)");
  bevat(tekst, "€ 35,00", "bedrag");
  bevat(tekst, `${SITE}/mijn/${CODE}`, "link in de tekstversie");
  bevat(html, `${SITE}/mijn/${CODE}`, "link in de HTML");
  if (html.includes("<a ")) throw new Error("geen klikbare link: Brevo herschrijft die voor tracking");
});

Deno.test("openingsactie: kortingscode voor een volgende les", () => {
  const zonder = bevestigingInhoud(leesBevestiging(basis)!, SITE);
  if (zonder.tekst.includes("korting")) throw new Error("zonder code geen zin over korting");
  const met = leesBevestiging({ ...basis, kortingscode: { code: "ABCD2345", korting_cent: 1500, geldig_tot: "2027-03-10T10:00:00+00:00" } })!;
  const { html, tekst } = bevestigingInhoud(met, SITE);
  bevat(tekst, "15,00 korting op een volgende losse les met de code ABCD2345", "code en bedrag");
  bevat(tekst, "tot en met 10 maart 2027", "geldig tot");
  bevat(html, "ABCD2345", "code in de HTML");
  gelijk(leesBevestiging({ ...basis, kortingscode: { code: "<b>x</b>", korting_cent: 1500, geldig_tot: "2027-03-10" } })?.kortingscode, null, "vreemde code wordt genegeerd");
});

Deno.test("cursus en strippenkaart", () => {
  const cursus = bevestigingInhoud(leesBevestiging({ ...basis, soort: "cursus", omschrijving: "Kleding herstellen en (ver)maken", aantal_lessen: 6, bedrag_cent: 18500 })!, SITE);
  bevat(cursus.tekst, "cursus Kleding herstellen en (ver)maken geboekt en € 185,00 betaald", "cursus");
  bevat(cursus.tekst, "De eerste van de 6 lessen is op donderdag 14 januari om 10:00.", "eerste les");
  const kaart = bevestigingInhoud(leesBevestiging({ ...basis, soort: "strippenkaart", omschrijving: "Strippenkaart 5 lessen", les_begint_op: null, bedrag_cent: 15500 })!, SITE);
  gelijk(kaart.onderwerp, "Je strippenkaart bij Naald&Raad", "onderwerp kaart");
  bevat(kaart.tekst, "Je Strippenkaart 5 lessen staat klaar en je hebt € 155,00 betaald.", "kaart");
});

Deno.test("naam wordt ge-escaped in HTML", () => {
  const { html } = bevestigingInhoud(leesBevestiging({ ...basis, voornaam: '<img src=x onerror="a">' })!, SITE);
  if (html.includes("<img src=x")) throw new Error("HTML-injectie mogelijk");
  bevat(html, "&lt;img src=x", "ge-escaped");
});

Deno.test("verzoek naar Brevo", async () => {
  let verzoek: { url: string; init: RequestInit } | null = null;
  const nep = ((url: string, init: RequestInit) => {
    verzoek = { url, init };
    return Promise.resolve(new Response("{}", { status: 201 }));
  }) as unknown as typeof fetch;
  gelijk(await stuurBevestiging(cfg, leesBevestiging(basis)!, SITE, nep), true, "ok");
  const body = JSON.parse(String(verzoek!.init.body));
  gelijk(body.to, [{ email: "anna@example.nl", name: "Anna" }], "ontvanger");
  gelijk(body.replyTo, { email: "judith@example.com", name: "Naald&Raad" }, "antwoord aan Judith");
  gelijk(body.tags, ["bevestiging"], "tag");
});

Deno.test("fout bij Brevo: false, geen exceptie, geen naam, adres of link in de log", async () => {
  const logs: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => logs.push(a.join(" "));
  try {
    const f1 = (() => Promise.resolve(new Response("nee", { status: 401 }))) as unknown as typeof fetch;
    const f2 = (() => Promise.reject(new Error("weg"))) as unknown as typeof fetch;
    gelijk(await stuurBevestiging(cfg, leesBevestiging(basis)!, SITE, f1), false, "401");
    gelijk(await stuurBevestiging(cfg, leesBevestiging(basis)!, SITE, f2), false, "netwerk");
  } finally {
    console.error = orig;
  }
  if (logs.some((l) => l.includes("anna@") || l.includes("Anna") || l.includes(CODE))) throw new Error("persoonsgegevens of link in log");
});

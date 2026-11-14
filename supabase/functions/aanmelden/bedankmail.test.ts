// Draaien: npx deno test supabase/functions/aanmelden/bedankmail.test.ts
import { bedankmailInhoud, leesMailConfig, stuurBedankmail } from "./bedankmail.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

const env = (o: Record<string, string>) => (k: string) => o[k];

Deno.test("zonder sleutel of afzender: geen mail", () => {
  gelijk(leesMailConfig(env({})), null, "leeg");
  gelijk(leesMailConfig(env({ BREVO_API_KEY: "x" })), null, "geen afzender");
  gelijk(leesMailConfig(env({ BREVO_API_KEY: "x", MAIL_AFZENDER: "geen-adres" })), null, "ongeldige afzender");
});

Deno.test("config met standaardwaarden", () => {
  const c = leesMailConfig(env({ BREVO_API_KEY: "x", MAIL_AFZENDER: "info@naaldenraad.nl", MAIL_ANTWOORD_AAN: "fout" }))!;
  gelijk([c.afzenderNaam, c.antwoordAan, c.apiUrl], ["Naald&Raad", undefined, "https://api.brevo.com/v3/smtp/email"], "standaard");
});

Deno.test("voornaam wordt ge-escaped in HTML", () => {
  const { html, tekst } = bedankmailInhoud('<img src=x onerror="a">');
  if (html.includes("<img src=x")) throw new Error("HTML-injectie mogelijk");
  if (!html.includes("&lt;img src=x")) throw new Error("naam hoort ge-escaped in de HTML te staan");
  if (!tekst.startsWith("Hoi <img")) throw new Error("tekstversie hoort de naam letterlijk te bevatten");
});

Deno.test("stuurt juiste verzoek naar Brevo", async () => {
  let verzoek: { url: string; init: RequestInit } | null = null;
  const nepFetch = ((url: string, init: RequestInit) => {
    verzoek = { url, init };
    return Promise.resolve(new Response("{}", { status: 201 }));
  }) as unknown as typeof fetch;
  const cfg = leesMailConfig(env({ BREVO_API_KEY: "sleutel", MAIL_AFZENDER: "info@naaldenraad.nl", MAIL_ANTWOORD_AAN: "judith@example.com" }))!;
  const ok = await stuurBedankmail(cfg, { email: "a@example.com", voornaam: "Anna" }, nepFetch);
  gelijk(ok, true, "ok");
  const v = verzoek!;
  const body = JSON.parse(String(v.init.body));
  gelijk(v.url, "https://api.brevo.com/v3/smtp/email", "url");
  gelijk((v.init.headers as Record<string, string>)["api-key"], "sleutel", "sleutel");
  gelijk(body.sender, { name: "Naald&Raad", email: "info@naaldenraad.nl" }, "afzender");
  gelijk(body.to, [{ email: "a@example.com", name: "Anna" }], "ontvanger");
  gelijk(body.replyTo, { email: "judith@example.com", name: "Naald&Raad" }, "antwoord aan");
  gelijk(body.subject, "Welkom bij de nieuwsbrief van Naald&Raad", "onderwerp");
  if (!body.htmlContent.includes("https://naaldenraad.nl/mail/logo-naaldenraad.png")) throw new Error("logo ontbreekt");
  if (!body.textContent.includes("Beantwoord deze mail")) throw new Error("afmeldtekst ontbreekt");
  if (body.htmlContent.includes("<a ")) throw new Error("geen klikbare links: Brevo herschrijft die voor tracking");
});

Deno.test("fout van Brevo of netwerk: false, geen exceptie, geen persoonsgegevens in log", async () => {
  const cfg = leesMailConfig(env({ BREVO_API_KEY: "x", MAIL_AFZENDER: "info@naaldenraad.nl" }))!;
  const logs: string[] = [];
  const orig = console.error;
  console.error = (...a: unknown[]) => logs.push(a.join(" "));
  try {
    const f1 = (() => Promise.resolve(new Response("nee", { status: 401 }))) as unknown as typeof fetch;
    const f2 = (() => Promise.reject(new Error("weg"))) as unknown as typeof fetch;
    gelijk(await stuurBedankmail(cfg, { email: "geheim@example.com", voornaam: "Bea" }, f1), false, "401");
    gelijk(await stuurBedankmail(cfg, { email: "geheim@example.com", voornaam: "Bea" }, f2), false, "netwerk");
  } finally {
    console.error = orig;
  }
  if (logs.some((l) => l.includes("geheim@") || l.includes("Bea"))) throw new Error("persoonsgegevens in log");
});

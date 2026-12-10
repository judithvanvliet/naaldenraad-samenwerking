// Bevestigingsmail na een geslaagde betaling, met de eigen link naar Mijn lessen. Via de transactionele API van Brevo,
// met dezelfde configuratie als de bedankmail van de nieuwsbrief.
// De link geeft zonder wachtwoord toegang tot de boekingen van deze klant. Daarom:
//  * nooit loggen (ook niet de toegangscode), alleen foutcodes;
//  * geen klikbare <a>-link, want Brevo herschrijft links voor kliktracking en dan loopt de sleutel via hun server.
//    Mailprogramma's maken van de platte link meestal zelf een klikbare link.
// TEKST IS EEN VOORSTEL (2-12-2026). John of Judith past hem aan voor de livegang.
import type { MailConfig } from "../aanmelden/bedankmail.ts";

export type Bevestiging = {
  voornaam: string;
  email: string;
  toegangscode: string;
  soort: "losse_les" | "strippenkaart" | "cursus";
  omschrijving: string;
  les_begint_op: string | null;
  aantal_lessen: number | null;
  bedrag_cent: number;
  /** Openingsactie: code voor een volgende losse les, alleen na een losse les zonder code. */
  kortingscode: { code: string; korting_cent: number; geldig_tot: string } | null;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Controleert wat de database teruggaf. Null als er iets ontbreekt; dan geen mail. */
export function leesBevestiging(d: Record<string, unknown>): Bevestiging | null {
  const soort = d.soort;
  if (soort !== "losse_les" && soort !== "strippenkaart" && soort !== "cursus") return null;
  if (typeof d.voornaam !== "string" || typeof d.email !== "string" || !EMAIL_RE.test(d.email)) return null;
  if (typeof d.toegangscode !== "string" || !UUID_RE.test(d.toegangscode)) return null;
  if (typeof d.omschrijving !== "string" || typeof d.bedrag_cent !== "number") return null;
  return {
    voornaam: d.voornaam,
    email: d.email,
    toegangscode: d.toegangscode,
    soort,
    omschrijving: d.omschrijving,
    les_begint_op: typeof d.les_begint_op === "string" ? d.les_begint_op : null,
    aantal_lessen: typeof d.aantal_lessen === "number" ? d.aantal_lessen : null,
    bedrag_cent: d.bedrag_cent,
    kortingscode: leesKortingscode(d.kortingscode),
  };
}

function leesKortingscode(k: unknown): Bevestiging["kortingscode"] {
  if (!k || typeof k !== "object") return null;
  const { code, korting_cent, geldig_tot } = k as Record<string, unknown>;
  if (typeof code !== "string" || !/^[A-Z0-9]{8}$/.test(code)) return null;
  if (typeof korting_cent !== "number" || typeof geldig_tot !== "string") return null;
  return { code, korting_cent, geldig_tot };
}

const TZ = "Europe/Amsterdam";
const dagFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
const tijdFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
const dagEnTijd = (iso: string) => `${dagFmt.format(new Date(iso))} om ${tijdFmt.format(new Date(iso))}`;
const datumFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: TZ, day: "numeric", month: "long", year: "numeric" });
const euro = (cent: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cent / 100);

const HTML_TEKENS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => HTML_TEKENS[c]);

// Kleuren en letters uit de huisstijl, gelijk aan de bedankmail.
const AUBERGINE = "#4C3845";
const MAGENTA = "#A31866";
const OUDROZE = "#B7819A";
const CREME = "#FBF5F3";
const GEDEMPT = "#6E5A66";
const TEKST = "'Nunito Sans','Avenir Next',Arial,Helvetica,sans-serif";
const KOP = "'Archivo Narrow','Arial Narrow',Arial,sans-serif";
const LOGO = "https://naaldenraad.nl/mail/logo-naaldenraad.png";

function alineas(b: Bevestiging): string[] {
  const bedrag = euro(b.bedrag_cent);
  if (b.soort === "strippenkaart") {
    return [
      `Je ${b.omschrijving} staat klaar en je hebt ${bedrag} betaald.`,
      "In Mijn lessen boek je met je strippen zelf een les en zie je hoeveel strippen je nog over hebt.",
    ];
  }
  if (b.soort === "cursus") {
    const lessen = b.aantal_lessen ? `de ${b.aantal_lessen} lessen` : "de lessen";
    const start = b.les_begint_op ? ` De eerste van ${lessen} is op ${dagEnTijd(b.les_begint_op)}.` : "";
    return [
      `Je hebt de cursus ${b.omschrijving} geboekt en ${bedrag} betaald.${start}`,
      "In Mijn lessen zie je alle lessen van de cursus op een rij.",
    ];
  }
  const wanneer = b.les_begint_op ? ` op ${dagEnTijd(b.les_begint_op)}` : "";
  const delen = [
    `Je hebt ${b.omschrijving}${wanneer} geboekt en ${bedrag} betaald.`,
    "In Mijn lessen zie je je les terug en lees je tot wanneer je hem kunt verzetten.",
  ];
  if (b.kortingscode) {
    const k = b.kortingscode;
    delen.push(
      `Bij de opening krijg je ${euro(k.korting_cent)} korting op een volgende losse les met de code ${k.code}. ` +
        `Je kunt hem zelf gebruiken of aan een vriend of vriendin geven, en hij geldt tot en met ${datumFmt.format(new Date(k.geldig_tot))}.`,
    );
  }
  return delen;
}

const SLOT = "De link hieronder is alleen voor jou en werkt zonder wachtwoord, dus stuur deze mail niet door.";
const VRAAG = "Heb je een vraag, dan kun je gewoon op deze mail antwoorden.";
const VOET = "Je krijgt deze mail omdat je via naaldenraad.nl hebt geboekt.";

export function bevestigingInhoud(b: Bevestiging, siteUrl: string): { onderwerp: string; html: string; tekst: string } {
  const link = `${siteUrl.replace(/\/$/, "")}/mijn/${b.toegangscode}`;
  const onderwerp = b.soort === "strippenkaart" ? "Je strippenkaart bij Naald&Raad" : "Je boeking bij Naald&Raad";
  const delen = alineas(b);
  const tekst = [
    `Hoi ${b.voornaam},`,
    "",
    ...delen.flatMap((a) => [a, ""]),
    SLOT,
    "",
    link,
    "",
    VRAAG,
    "",
    "Hartelijke groet,",
    "Judith",
    "Naald&Raad",
    "",
    VOET,
  ].join("\n");

  const p = `style="margin:0 0 16px 0;font-family:${TEKST};font-size:16px;line-height:25px;color:${AUBERGINE};"`;
  const steek = `border-top:2px dashed ${OUDROZE};`;
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(onderwerp)}</title></head>
<body style="margin:0;padding:0;background:${CREME};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CREME};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:12px;">
<tr><td align="center" style="padding:28px 24px 8px 24px;">
<img src="${LOGO}" width="120" height="120" alt="Naald&amp;Raad" style="display:block;border:0;width:120px;height:120px;">
</td></tr>
<tr><td style="padding:8px 32px 0 32px;"><div style="${steek}font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 8px 32px;">
<p style="margin:0 0 16px 0;font-family:${KOP};font-size:24px;line-height:30px;color:${MAGENTA};">Hoi ${escapeHtml(b.voornaam)},</p>
${delen.map((a) => `<p ${p}>${escapeHtml(a)}</p>`).join("\n")}
<p ${p}>${escapeHtml(SLOT)}</p>
<p style="margin:0 0 20px 0;padding:14px 16px;background:${CREME};border-radius:8px;font-family:${TEKST};font-size:15px;line-height:22px;color:${MAGENTA};word-break:break-all;">${escapeHtml(link)}</p>
<p ${p}>${escapeHtml(VRAAG)}</p>
<p ${p}>Hartelijke groet,<br>Judith<br><span style="color:${MAGENTA};">Naald&amp;Raad</span></p>
</td></tr>
<tr><td style="padding:0 32px;"><div style="${steek}font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:16px 32px 28px 32px;font-family:${TEKST};font-size:13px;line-height:20px;color:${GEDEMPT};">
<span style="color:${MAGENTA};">naaldenraad.nl</span><br><br>${escapeHtml(VOET)}
</td></tr>
</table>
</td></tr></table></body></html>`;
  return { onderwerp, html, tekst };
}

/** Verstuurt de bevestiging. Geeft true bij succes; gooit nooit. Kort wachten: de webhook moet binnen 15 seconden antwoorden. */
export async function stuurBevestiging(
  cfg: MailConfig,
  b: Bevestiging,
  siteUrl: string,
  doeFetch: typeof fetch = fetch,
): Promise<boolean> {
  const { onderwerp, html, tekst } = bevestigingInhoud(b, siteUrl);
  const body: Record<string, unknown> = {
    sender: { name: cfg.afzenderNaam, email: cfg.afzender },
    to: [{ email: b.email, name: b.voornaam }],
    subject: onderwerp,
    htmlContent: html,
    textContent: tekst,
    tags: ["bevestiging"],
  };
  if (cfg.antwoordAan) body.replyTo = { email: cfg.antwoordAan, name: cfg.afzenderNaam };
  try {
    const res = await doeFetch(cfg.apiUrl, {
      method: "POST",
      headers: { "api-key": cfg.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
    await res.body?.cancel();
    if (!res.ok) {
      console.error("mollie-webhook: bevestiging mislukt", res.status);
      return false;
    }
    return true;
  } catch {
    console.error("mollie-webhook: bevestiging mislukt", "netwerk");
    return false;
  }
}

// Bedankmail na een nieuwe inschrijving, verstuurd via de transactionele API van Brevo.
// Een mislukte mail mag de inschrijving nooit laten mislukken. Nooit loggen met persoonsgegevens.

export type MailConfig = {
  apiKey: string;
  afzender: string; // bijv. info@naaldenraad.nl (domein geverifieerd in Brevo)
  afzenderNaam: string;
  antwoordAan?: string; // adres waar Judith antwoorden en afmeldingen ontvangt
  apiUrl: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Leest de configuratie uit de omgeving. Geeft null als de mail (nog) niet is ingesteld. */
export function leesMailConfig(env: (k: string) => string | undefined): MailConfig | null {
  const apiKey = env("BREVO_API_KEY");
  const afzender = env("MAIL_AFZENDER");
  if (!apiKey || !afzender || !EMAIL_RE.test(afzender)) return null;
  const antwoordAan = env("MAIL_ANTWOORD_AAN");
  return {
    apiKey,
    afzender,
    afzenderNaam: env("MAIL_AFZENDER_NAAM") || "Naald&Raad",
    antwoordAan: antwoordAan && EMAIL_RE.test(antwoordAan) ? antwoordAan : undefined,
    apiUrl: env("BREVO_API_URL") || "https://api.brevo.com/v3/smtp/email",
  };
}

const HTML_TEKENS: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => HTML_TEKENS[c]);
}

// Tekst: Judith van Vliet (13-11), licht geredigeerd. Huisstijl: kleuren en letters van de site (tailwind.config).
const ALINEAS = [
  "Wat ontzettend leuk dat je je hebt ingeschreven voor de nieuwsbrief van Naald&Raad! Achter de schermen werk ik al een hele tijd aan dit concept, en het voelt heel goed om het nu naar buiten te brengen.",
  "Zoals je misschien op de website hebt gezien, starten er in het nieuwe jaar verschillende naailessen. Daarover hoor je binnenkort meer.",
  "Dit is pas het begin van Naald&Raad, het begin van iets wat nog veel verder gaat groeien. Via deze nieuwsbrief blijf je op de hoogte van alles wat er komt. Bedankt voor het volgen!",
];
const AFMELDEN =
  "Je krijgt deze mail omdat je je hebt ingeschreven op naaldenraad.nl. Wil je de nieuwsbrief toch niet meer ontvangen? Beantwoord deze mail, dan haal ik je van de lijst.";
const SITE = "https://naaldenraad.nl";
const LOGO = `${SITE}/mail/logo-naaldenraad.png`;
const INSTAGRAM = "https://www.instagram.com/naald.en.raad/";

// Kleuren uit de huisstijl
const AUBERGINE = "#4C3845";
const MAGENTA = "#A31866";
const OUDROZE = "#B7819A";
const CREME = "#FBF5F3";
const GEDEMPT = "#6E5A66";
const TEKST = "'Nunito Sans','Avenir Next',Arial,Helvetica,sans-serif";
const KOP = "'Archivo Narrow','Arial Narrow',Arial,sans-serif";

export function bedankmailInhoud(voornaam: string): { onderwerp: string; html: string; tekst: string } {
  const naam = escapeHtml(voornaam);
  const onderwerp = "Welkom bij de nieuwsbrief van Naald&Raad";
  const tekst = [
    `Hoi ${voornaam},`,
    "",
    ...ALINEAS.flatMap((a) => [a, ""]),
    "Hartelijke groet,",
    "Judith",
    "Naald&Raad",
    "",
    `${SITE} · Instagram @naald.en.raad`,
    "",
    AFMELDEN,
  ].join("\n");

  const p = `style="margin:0 0 16px 0;font-family:${TEKST};font-size:16px;line-height:25px;color:${AUBERGINE};"`;
  const steek = `border-top:2px dashed ${OUDROZE};`; // stiklijn, zoals op de site
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(onderwerp)}</title></head>
<body style="margin:0;padding:0;background:${CREME};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${CREME};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#FFFFFF;border-radius:12px;">
<tr><td align="center" style="padding:28px 24px 8px 24px;">
<img src="${LOGO}" width="120" height="120" alt="Naald&amp;Raad" style="display:block;border:0;width:120px;height:120px;">
</td></tr>
<tr><td style="padding:8px 32px 0 32px;"><div style="${steek}font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td style="padding:24px 32px 8px 32px;">
<p style="margin:0 0 16px 0;font-family:${KOP};font-size:24px;line-height:30px;color:${MAGENTA};">Hoi ${naam},</p>
${ALINEAS.map((a) => `<p ${p}>${escapeHtml(a)}</p>`).join("\n")}
<p ${p}>Hartelijke groet,<br>Judith<br><span style="color:${MAGENTA};">Naald&amp;Raad</span></p>
</td></tr>
<tr><td style="padding:0 32px;"><div style="${steek}font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td align="center" style="padding:16px 32px 28px 32px;font-family:${TEKST};font-size:13px;line-height:20px;color:${GEDEMPT};">
<a href="${SITE}" style="color:${MAGENTA};text-decoration:underline;">naaldenraad.nl</a> &nbsp;·&nbsp; <a href="${INSTAGRAM}" style="color:${MAGENTA};text-decoration:underline;">Instagram @naald.en.raad</a><br><br>
${escapeHtml(AFMELDEN)}
</td></tr>
</table>
</td></tr></table></body></html>`;
  return { onderwerp, html, tekst };
}

/** Verstuurt de bedankmail. Geeft true bij succes; gooit nooit. */
export async function stuurBedankmail(
  cfg: MailConfig,
  ontvanger: { email: string; voornaam: string },
  doeFetch: typeof fetch = fetch,
): Promise<boolean> {
  const { onderwerp, html, tekst } = bedankmailInhoud(ontvanger.voornaam);
  const body: Record<string, unknown> = {
    sender: { name: cfg.afzenderNaam, email: cfg.afzender },
    to: [{ email: ontvanger.email, name: ontvanger.voornaam }],
    subject: onderwerp,
    htmlContent: html,
    textContent: tekst,
    tags: ["bedankmail"],
  };
  if (cfg.antwoordAan) body.replyTo = { email: cfg.antwoordAan, name: cfg.afzenderNaam };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await doeFetch(cfg.apiUrl, {
      method: "POST",
      headers: { "api-key": cfg.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.error("aanmelden: bedankmail mislukt", res.status);
      return false;
    }
    return true;
  } catch {
    console.error("aanmelden: bedankmail mislukt", "netwerk");
    return false;
  } finally {
    clearTimeout(timer);
  }
}

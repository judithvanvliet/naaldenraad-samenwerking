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

export function bedankmailInhoud(voornaam: string): { onderwerp: string; html: string; tekst: string } {
  const naam = escapeHtml(voornaam);
  const onderwerp = "Je staat op de lijst bij Naald&Raad";
  const tekst = [
    `Hoi ${voornaam},`,
    "",
    "Dank je wel voor je aanmelding! Je staat op de lijst.",
    "Zodra bekend is waar en wanneer de naailessen in Noordwijk starten, hoor je het als eerste.",
    "",
    "Tot snel aan de naaitafel,",
    "Judith",
    "Naald&Raad",
    "",
    "Je krijgt deze mail omdat je je hebt aangemeld op naaldenraad.nl.",
    "Wil je toch geen berichten meer ontvangen? Beantwoord deze mail, dan haal ik je van de lijst.",
  ].join("\n");
  const p = 'style="margin:0 0 14px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#4C3845;"';
  const html = `<!doctype html><html lang="nl"><body style="margin:0;padding:0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:30px;color:#A31866;">Naald&amp;Raad</td></tr>
<tr><td>
<p ${p}>Hoi ${naam},</p>
<p ${p}>Dank je wel voor je aanmelding! Je staat op de lijst.</p>
<p ${p}>Zodra bekend is waar en wanneer de naailessen in Noordwijk starten, hoor je het als eerste.</p>
<p ${p}>Tot snel aan de naaitafel,<br>Judith<br>Naald&amp;Raad</p>
</td></tr>
<tr><td style="padding:16px 0 0 0;border-top:1px solid #E6CECB;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#6E5A66;">
Je krijgt deze mail omdat je je hebt aangemeld op naaldenraad.nl. Wil je toch geen berichten meer ontvangen? Beantwoord deze mail, dan haal ik je van de lijst.
</td></tr>
</table></td></tr></table></body></html>`;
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

// Gedeeld door mail-ophalen en mail-versturen: instellingen van de mailbox en het omzetten van een mail naar
// wat in de database mag (kale adressen, platte tekst, geen bijlagen, geen volledige kopregels).
// Het wachtwoord komt alleen uit de geheimen van de functie en komt nooit in een antwoord of logregel.

export type MailConfig = {
  host: string;
  gebruiker: string;
  wachtwoord: string;
  imapPoort: number;
  smtpPoort: number;
  /** Uit alleen lokaal tegen de testserver; Mijndomein werkt met SSL op 993 en 465. */
  tls: boolean;
  naam: string;
};

export function leesMailConfig(env: (k: string) => string | undefined): MailConfig | null {
  const gebruiker = env("MAIL_GEBRUIKER")?.trim().toLowerCase();
  const wachtwoord = env("MAIL_WACHTWOORD");
  if (!gebruiker || !wachtwoord) return null;
  return {
    host: env("MAIL_HOST")?.trim() || "mail.mijndomein.nl",
    gebruiker,
    wachtwoord,
    imapPoort: Number(env("MAIL_IMAP_POORT") || 993),
    smtpPoort: Number(env("MAIL_SMTP_POORT") || 465),
    tls: env("MAIL_TLS") !== "uit",
    naam: env("MAIL_NAAM")?.trim() || "Naald&Raad",
  };
}

/** Namen die mailservers gebruiken voor de map met verzonden berichten, als de server hem niet met \Sent markeert. */
const VERZONDEN_NAMEN = ["sent", "sent items", "sent messages", "verzonden", "verzonden items", "inbox.sent"];

type MapInfo = { path: string; specialUse?: string };

/** Zoekt de map met verzonden berichten: eerst de markering \Sent, dan een bekende naam. Geeft null als er geen is. */
export function zoekVerzonden(mappen: MapInfo[]): string | null {
  return mappen.find((m) => m.specialUse === "\\Sent")?.path ??
    mappen.find((m) => VERZONDEN_NAMEN.includes(m.path.toLowerCase()))?.path ?? null;
}

const ADRES_RE =/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** Het kale adres in kleine letters, of null als het geen geldig adres is. */
export function kaalAdres(a: string | null | undefined): string | null {
  const m = /<([^>]+)>/.exec(a ?? "");
  const kaal = (m ? m[1] : a ?? "").trim().toLowerCase();
  return ADRES_RE.test(kaal) && kaal.length <= 254 ? kaal : null;
}

/** Geen regeleinden of stuurtekens in een kopregel, zodat niemand een eigen kopregel kan inschuiven. */
export function veiligeKopregel(s: string, max = 300): string {
  // deno-lint-ignore no-control-regex
  return s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

const ENTITEITEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** Ruwe omzetting van HTML naar platte tekst, alleen voor mails zonder tekstdeel. Er wordt niets uitgevoerd. */
export function htmlNaarTekst(html: string): string {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#?\w+);/g, (v, e) => ENTITEITEN[e.toLowerCase()] ?? (e.startsWith("#") ? String.fromCharCode(Number(e.slice(1)) || 32) : v))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Wat postal-mime teruggeeft, voor zover wij het gebruiken. */
export type Ontleed = {
  messageId?: string;
  inReplyTo?: string;
  references?: string;
  subject?: string;
  date?: string;
  from?: { address?: string };
  to?: { address?: string }[];
  text?: string;
  html?: string;
  attachments?: unknown[];
};

export type Bericht = {
  message_id: string;
  in_reply_to: string | null;
  references: string[];
  richting: "in" | "uit";
  van: string;
  aan: string;
  onderwerp: string;
  datum: string;
  tekst: string;
  heeft_bijlage: boolean;
};

/** Zet een ontlede mail om naar een bericht voor de database. Geeft null als er geen bruikbaar adres in staat. */
export function naarBericht(m: Ontleed, eigenAdres: string, map: "INBOX" | "Sent", uid: number): Bericht | null {
  const van = kaalAdres(m.from?.address);
  const aan = kaalAdres(m.to?.[0]?.address);
  if (!van || !aan) return null;
  const richting: "in" | "uit" = map === "Sent" || van === eigenAdres ? "uit" : "in";
  const datum = m.date && !Number.isNaN(Date.parse(m.date)) ? new Date(m.date).toISOString() : new Date().toISOString();
  const tekst = (m.text?.trim() ? m.text : m.html ? htmlNaarTekst(m.html) : "").slice(0, 50000);
  return {
    // Zonder Message-ID een vaste vervanger per map en nummer, zodat het bericht ook dan niet dubbel binnenkomt.
    message_id: veiligeKopregel(m.messageId || `<geen-id-${map}-${uid}-${datum}@naaldenraad>`, 500),
    in_reply_to: m.inReplyTo ? veiligeKopregel(m.inReplyTo, 500) : null,
    references: (m.references ?? "").split(/\s+/).filter((r) => r.startsWith("<")).slice(-20),
    richting,
    van,
    aan,
    onderwerp: veiligeKopregel(m.subject ?? ""),
    datum,
    tekst,
    heeft_bijlage: (m.attachments?.length ?? 0) > 0,
  };
}

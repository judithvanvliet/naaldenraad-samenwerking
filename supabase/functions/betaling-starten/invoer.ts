// Invoer van het boekformulier controleren. Los van index.ts, zodat het zonder server te testen is.

export type Soort = "losse_les" | "strippenkaart" | "cursus";

/** Het e-mailadres zit er bewust niet in: dat komt uit het ingelogde account, nooit uit de browser.
 *  `code` is een kortingscode voor een losse les (openingsactie). Alleen hoofdletters en cijfers, zonder spaties. */
export type StartInvoer = { soort: Soort; id: string; voornaam: string; token: string; code?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STUURTEKENS_RE = /[\u0000-\u001f\u007f]/;

/** Welke databasefunctie bij welke soort hoort, en hoe de parameter voor het id heet. */
export const RPC_VOOR: Record<Soort, { functie: string; param: string }> = {
  losse_les: { functie: "boek_losse_les", param: "p_lesmoment" },
  strippenkaart: { functie: "koop_strippenkaart", param: "p_kaartsoort" },
  cursus: { functie: "boek_cursus", param: "p_cursus" },
};

/** Geeft de schone invoer terug, of null als er iets niet klopt. De database controleert daarna nog eens. */
export function leesStartInvoer(b: Record<string, unknown>): StartInvoer | null {
  const soort = b.soort;
  if (soort !== "losse_les" && soort !== "strippenkaart" && soort !== "cursus") return null;
  const id = typeof b.id === "string" ? b.id.trim() : "";
  const voornaam = typeof b.voornaam === "string" ? b.voornaam.trim() : "";
  const token = typeof b.token === "string" ? b.token : "";
  const code = typeof b.code === "string" ? b.code.replace(/[\s-]/g, "").toUpperCase() : "";
  if (code && (soort !== "losse_les" || !/^[A-Z0-9]{1,20}$/.test(code))) return null;
  const geldig =
    UUID_RE.test(id) &&
    voornaam.length >= 1 &&
    voornaam.length <= 60 &&
    !STUURTEKENS_RE.test(voornaam) &&
    token.length > 0 &&
    token.length <= 2048;
  return geldig ? { soort, id: id.toLowerCase(), voornaam, token, ...(code ? { code } : {}) } : null;
}

/** Het inlogtoken uit de Authorization-kop, of null als dat er niet is. */
export function leesInlogtoken(kop: string | null): string | null {
  return /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(kop ?? "")?.[1] ?? null;
}

/** Het bevestigde adres van een account, of de reden waarom iemand nog niet kan boeken. */
export function accountAdres(user: { email?: string | null; email_confirmed_at?: string | null } | null): { email: string } | { code: string } {
  if (!user?.email) return { code: "niet_ingelogd" };
  if (!user.email_confirmed_at) return { code: "account_niet_bevestigd" };
  return { email: user.email.toLowerCase() };
}

/** Een honeypotveld dat een mens niet ziet. Ingevuld betekent een bot. */
export function isBot(b: Record<string, unknown>): boolean {
  return typeof b.website === "string" && b.website.trim() !== "";
}

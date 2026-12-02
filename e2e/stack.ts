import { execFileSync, execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

// Hulpjes voor de lokale Supabase-stack. Alleen testdata; nooit tegen productie.

const CONTAINER = "supabase_db_naaldenraad-a";

function stackEnv(): Record<string, string> {
  const uit = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const env: Record<string, string> = {};
  for (const regel of uit.split(/\r?\n/)) {
    const m = regel.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

export const stack = stackEnv();
if (!stack.API_URL?.includes("127.0.0.1")) throw new Error("Deze tests draaien alleen tegen de lokale stack.");

export function sql(query: string): string {
  return execFileSync("docker", ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-At", "-q", "-v", "ON_ERROR_STOP=1"], {
    input: query,
    encoding: "utf8",
  }).trim();
}

export const uniek = () => randomBytes(4).toString("hex");
export const testWachtwoord = () => `e2e-${randomBytes(12).toString("base64url")}`;

/** Maakt een bevestigd account aan via de admin-API van de lokale stack. */
export async function maakAccount(email: string, wachtwoord: string, meta: Record<string, string> = {}): Promise<string> {
  const res = await fetch(`${stack.API_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: { apikey: stack.SERVICE_ROLE_KEY, Authorization: `Bearer ${stack.SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: wachtwoord, email_confirm: true, user_metadata: meta.voornaam ? { privacy_versie: "e2e", ...meta } : meta }),
  });
  if (!res.ok) throw new Error(`Account aanmaken mislukt: ${res.status}`);
  return ((await res.json()) as { id: string }).id;
}

/** Haalt de eerste link uit de nieuwste mail aan dit adres (Mailpit). */
export async function linkUitMail(aan: string, bevat: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const zoek = await fetch(`${stack.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${aan}"`)}`);
    const { messages } = (await zoek.json()) as { messages: { ID: string }[] };
    if (messages?.length) {
      const bericht = (await (await fetch(`${stack.MAILPIT_URL}/api/v1/message/${messages[0].ID}`)).json()) as { Text: string };
      const link = bericht.Text.match(/https?:\/\/[^\s)\]]+/g)?.find((l) => l.includes(bevat));
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Geen mail met link voor ${aan}`);
}

/** Anonieme REST-aanroep, zoals een willekeurige bezoeker die met de publieke sleutel doet. */
export async function rest(pad: string, token?: string, init: RequestInit = {}) {
  return fetch(`${stack.API_URL}/rest/v1/${pad}`, {
    ...init,
    headers: { apikey: stack.ANON_KEY, Authorization: `Bearer ${token ?? stack.ANON_KEY}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

/** Openbaar testtoken van Cloudflare; slaagt alleen met de testsecret in de lokale config. */
export const TEST_CAPTCHA = "XXXX.DUMMY.TOKEN.XXXX";

export function inlogApi(email: string, wachtwoord: string, captcha: string | null = TEST_CAPTCHA) {
  return fetch(`${stack.API_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: stack.ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: wachtwoord, ...(captcha ? { gotrue_meta_security: { captcha_token: captcha } } : {}) }),
  });
}

export async function tokenVoor(email: string, wachtwoord: string): Promise<string> {
  const res = await inlogApi(email, wachtwoord);
  if (!res.ok) throw new Error(`Inloggen mislukt: ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

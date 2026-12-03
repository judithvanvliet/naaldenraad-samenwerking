// Gedeeld door de publieke Edge Functions van het boeken: origin, CORS, antwoorden, invoer lezen en Turnstile.
// Zelfde regels als de functie `aanmelden`. Geen IP-adressen, nooit loggen met persoonsgegevens.

const VASTE_ORIGINS = new Set(["https://naaldenraad.nl", "https://www.naaldenraad.nl"]);
const LOCALHOST_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;

export function toegestaneOrigin(origin: string | null): origin is string {
  return !!origin && (VASTE_ORIGINS.has(origin) || LOCALHOST_RE.test(origin));
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function antwoord(status: number, body: Record<string, unknown>, origin?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(origin ? corsHeaders(origin) : {}),
    },
  });
}

/** Leest een JSON-object van hooguit `max` tekens. Geeft null bij te groot, ongeldig of geen object. */
export async function leesJsonObject(req: Request, max: number): Promise<Record<string, unknown> | null> {
  try {
    const tekst = await req.text();
    if (tekst.length > max) return null;
    const ruw: unknown = JSON.parse(tekst);
    if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) return null;
    return ruw as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function controleerTurnstile(token: string, geheim: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const form = new FormData();
  form.append("secret", geheim);
  form.append("response", token);
  form.append("idempotency_key", crypto.randomUUID());
  // Bewust geen remoteip: we sturen het IP-adres van de bezoeker niet door.
  try {
    const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.success === true;
  } catch {
    return false;
  }
}

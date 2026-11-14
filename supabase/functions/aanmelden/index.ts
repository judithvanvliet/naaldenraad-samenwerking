// Edge Function "aanmelden": publieke nieuwsbriefinschrijving voor naaldenraad.nl.
// Volgorde: CORS → methode/omvang → honeypot → validatie → Turnstile (server-side) → interesses toetsen aan de
// zichtbare lesblokken → upsert op e-mail
// → bedankmail (alleen bij een nieuw adres, en alleen als Brevo is ingesteld).
// Geen IP-adressen opslaan of doorsturen. Nooit loggen met persoonsgegevens.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { leesMailConfig, stuurBedankmail } from "./bedankmail.ts";
import { leesInteresses, toetsInteresses } from "./interesses.ts";

// Versie van de toestemmingstekst bij het vinkje:
// "Ik wil de nieuwsbrief van Naald&Raad ontvangen. Afmelden kan altijd. Lees de privacyverklaring."
// Verhoog deze waarde als de tekst of de privacyverklaring inhoudelijk verandert.
const TOESTEMMING_VERSIE = "2026-11-14-v4"; // v4: anonieme opentelling door Brevo; v3: Supabase-doorgifte, IP-zin

const VASTE_ORIGINS = new Set(["https://naaldenraad.nl", "https://www.naaldenraad.nl"]);
const LOCALHOST_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUURTEKENS_RE = /[\u0000-\u001f\u007f]/;
const MAX_BODY = 4096;

const MELDING = {
  invoer: "Controleer je voornaam en e-mailadres en probeer het opnieuw.",
  mens: "We konden niet controleren of je een mens bent. Vernieuw de pagina en probeer het opnieuw.",
  algemeen: "Het aanmelden lukte nu niet. Probeer het over een paar minuten nog eens.",
};

function toegestaneOrigin(origin: string | null): origin is string {
  return !!origin && (VASTE_ORIGINS.has(origin) || LOCALHOST_RE.test(origin));
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function antwoord(status: number, body: Record<string, unknown>, origin?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...(origin ? corsHeaders(origin) : {}),
    },
  });
}

async function controleerTurnstile(token: string, geheim: string): Promise<boolean> {
  const form = new FormData();
  form.append("secret", geheim);
  form.append("response", token);
  form.append("idempotency_key", crypto.randomUUID());
  // Bewust geen remoteip: we sturen het IP-adres van de bezoeker niet door.
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.success === true;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  if (!toegestaneOrigin(origin)) {
    return antwoord(403, { ok: false, fout: MELDING.algemeen });
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return antwoord(405, { ok: false, fout: MELDING.algemeen }, origin);
  }

  // Omvang begrenzen en JSON veilig lezen.
  let ruw: unknown;
  try {
    const tekst = await req.text();
    if (tekst.length > MAX_BODY) return antwoord(413, { ok: false, fout: MELDING.invoer }, origin);
    ruw = JSON.parse(tekst);
  } catch {
    return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);
  }
  if (!ruw || typeof ruw !== "object" || Array.isArray(ruw)) {
    return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);
  }
  const b = ruw as Record<string, unknown>;

  // Honeypot: ingevuld = bot. Doe alsof het gelukt is, maar sla niets op.
  if (typeof b.website === "string" && b.website.trim() !== "") {
    return antwoord(200, { ok: true }, origin);
  }

  // Validatie.
  const voornaam = typeof b.voornaam === "string" ? b.voornaam.trim() : "";
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const token = typeof b.token === "string" ? b.token : "";
  const gekozen = leesInteresses(b.interesses);

  const geldig =
    voornaam.length >= 1 &&
    voornaam.length <= 60 &&
    !STUURTEKENS_RE.test(voornaam) &&
    email.length <= 254 &&
    EMAIL_RE.test(email) &&
    b.toestemming === true &&
    gekozen !== null &&
    token.length > 0 &&
    token.length <= 2048;

  if (!geldig) {
    return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);
  }

  // Turnstile server-side.
  const geheim = Deno.env.get("TURNSTILE_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!geheim || !supabaseUrl || !serviceKey) {
    console.error("aanmelden: configuratie onvolledig");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }
  if (!(await controleerTurnstile(token, geheim))) {
    return antwoord(400, { ok: false, fout: MELDING.mens }, origin);
  }

  // Opslaan: bestaand adres stil bijwerken, zodat de reactie niet verraadt of iemand al op de lijst stond.
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Interesses: alleen titels van blokken die nu op de site staan. Lukt ophalen niet, dan zonder interesses verder.
  const blokken = await supabase.from("lesblokken").select("titel").eq("zichtbaar", true);
  if (blokken.error) console.error("aanmelden: lesblokken ophalen mislukt", blokken.error.code ?? "onbekend");
  const toetsing = toetsInteresses(gekozen as string[], blokken.error ? null : blokken.data.map((r) => r.titel));
  if (!toetsing.ok) {
    return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);
  }
  const interesses = toetsing.interesses;

  // Bestond het adres al? Dan geen nieuwe bedankmail (voorkomt dat iemand een ander adres kan bestoken).
  const bestaand = await supabase.from("aanmeldingen").select("id").eq("email", email).maybeSingle();
  if (bestaand.error) {
    console.error("aanmelden: opzoeken mislukt", bestaand.error.code ?? "onbekend");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }
  const isNieuw = bestaand.data === null;

  const { error } = await supabase.from("aanmeldingen").upsert(
    {
      voornaam,
      email,
      interesses,
      toestemming_versie: TOESTEMMING_VERSIE,
      bijgewerkt_op: new Date().toISOString(),
    },
    { onConflict: "email" },
  );
  if (error) {
    // Alleen de foutcode loggen, geen invoer.
    console.error("aanmelden: opslaan mislukt", error.code ?? "onbekend");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }

  // Bedankmail. Mislukt die, dan blijft de inschrijving gewoon staan.
  const mailCfg = leesMailConfig((k) => Deno.env.get(k));
  if (isNieuw && mailCfg) {
    await stuurBedankmail(mailCfg, { email, voornaam });
  }

  return antwoord(200, { ok: true }, origin);
});

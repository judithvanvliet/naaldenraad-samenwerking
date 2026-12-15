// Edge Function "betaling-starten": een les, cursus of strippenkaart boeken en de betaling bij Mollie starten.
// Volgorde: CORS → methode/omvang → honeypot → validatie → inlog (boeken kan alleen met een
// bevestigd account, besluit 15-12) → Turnstile (server-side) → boeken in de database
// (plek vasthouden en betaling aanmaken in één transactie, met de grens van drie openstaande betalingen)
// → betaling aanmaken bij Mollie → Mollie-id en betaallink vastleggen → betaallink terug naar de bezoeker.
// Het bedrag komt altijd uit de database en het e-mailadres uit het account, nooit uit de browser. Geen IP-adressen. Logs alleen met foutcodes.
// Leidraad: docs/2026-12-02-architectuurbesluit.md en docs/2026-12-02-bouwplan-mollie.md (stap 2).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { antwoord, controleerTurnstile, corsHeaders, leesJsonObject, toegestaneOrigin } from "../_gedeeld/http.ts";
import { betaalVerzoekBody, leesMollieConfig, maakMollieBetaling } from "../_gedeeld/mollie.ts";
import { accountAdres, isBot, leesInlogtoken, leesStartInvoer, RPC_VOOR } from "./invoer.ts";

const MAX_BODY = 4096;

const MELDING = {
  invoer: "Controleer je voornaam en probeer het opnieuw.",
  niet_ingelogd: "Om te boeken heb je een account nodig. Log in of maak een account aan.",
  account_niet_bevestigd: "Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.",
  mens: "We konden niet controleren of je een mens bent. Vernieuw de pagina en probeer het opnieuw.",
  algemeen: "Het boeken lukte nu niet. Probeer het over een paar minuten nog eens.",
  betalen: "Betalen lukt op dit moment niet. Je plek is weer vrijgegeven. Probeer het over een paar minuten nog eens.",
};

type RpcFout = { code?: string; details?: string; message?: string } | null;

/** Een spelregelfout uit de database (P0001) heeft een vaste code en een zin voor de bezoeker. */
function spelregel(fout: RpcFout): { code: string; fout: string } | null {
  return fout?.code === "P0001" && fout.details && fout.message ? { code: fout.details, fout: fout.message } : null;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!toegestaneOrigin(origin)) return antwoord(403, { ok: false, fout: MELDING.algemeen });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return antwoord(405, { ok: false, fout: MELDING.algemeen }, origin);

  const b = await leesJsonObject(req, MAX_BODY);
  if (!b || isBot(b)) return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);
  const invoer = leesStartInvoer(b);
  if (!invoer) return antwoord(400, { ok: false, fout: MELDING.invoer }, origin);

  const env = (k: string) => Deno.env.get(k);
  const geheim = env("TURNSTILE_SECRET_KEY");
  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const siteUrl = env("SITE_URL");
  const webhookUrl = env("MOLLIE_WEBHOOK_URL");
  const mollie = leesMollieConfig(env);
  if (!geheim || !supabaseUrl || !serviceKey || !mollie || !siteUrl || !webhookUrl) {
    console.error("betaling-starten: configuratie onvolledig");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Wie boekt: de auth-server controleert het token. De publieke sleutel of een verlopen inlog levert geen gebruiker op.
  const inlog = leesInlogtoken(req.headers.get("Authorization"));
  const account = accountAdres(inlog ? (await db.auth.getUser(inlog)).data.user : null);
  if ("code" in account) {
    return antwoord(401, { ok: false, code: account.code, fout: MELDING[account.code as "niet_ingelogd" | "account_niet_bevestigd"] }, origin);
  }

  if (!(await controleerTurnstile(invoer.token, geheim))) {
    return antwoord(400, { ok: false, fout: MELDING.mens }, origin);
  }

  // Boeken: plek vasthouden (of kaart klaarzetten) en een openstaande betaling aanmaken.
  const { functie, param } = RPC_VOOR[invoer.soort];
  const args: Record<string, string> = { [param]: invoer.id, p_voornaam: invoer.voornaam, p_email: account.email };
  if (invoer.code) args.p_code = invoer.code; // alleen bij een losse les; de database rekent de korting
  const geboekt = await db.rpc(functie, args);
  if (geboekt.error) {
    const regel = spelregel(geboekt.error as RpcFout);
    if (regel) return antwoord(409, { ok: false, ...regel }, origin);
    console.error("betaling-starten: boeken mislukt", geboekt.error.code ?? "onbekend");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }
  const betalingId = (geboekt.data as { betaling_id?: unknown })?.betaling_id;
  if (typeof betalingId !== "string") {
    console.error("betaling-starten: geen betaling-id");
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }

  // Wat er betaald moet worden, uit de database.
  const info = await db.rpc("betaling_bekijken", { p_betaling: betalingId });
  const bedragCent = (info.data as { bedrag_cent?: unknown })?.bedrag_cent;
  const omschrijving = (info.data as { omschrijving?: unknown })?.omschrijving;
  if (info.error || typeof bedragCent !== "number" || typeof omschrijving !== "string") {
    console.error("betaling-starten: betaling ophalen mislukt", info.error?.code ?? "onbekend");
    await sluitAf(db, betalingId);
    return antwoord(500, { ok: false, fout: MELDING.algemeen }, origin);
  }

  // Betaling aanmaken bij Mollie. Lukt dat niet, dan de plek meteen vrijgeven.
  const body = betaalVerzoekBody({ bedragCent, omschrijving, betalingId, siteUrl, webhookUrl, methode: mollie.methode });
  const aangemaakt = await maakMollieBetaling(mollie, body, betalingId);
  if (!aangemaakt) {
    console.error("betaling-starten: Mollie maakte geen betaling aan");
    await sluitAf(db, betalingId);
    return antwoord(502, { ok: false, fout: MELDING.betalen }, origin);
  }

  // Koppelen. Zonder koppeling kan de webhook de betaling niet vinden, dus dan niet doorsturen naar Mollie.
  const gekoppeld = await db.rpc("betaling_koppel_mollie", {
    p_betaling: betalingId,
    p_mollie_id: aangemaakt.id,
    p_checkout_url: aangemaakt.checkoutUrl,
  });
  if (gekoppeld.error) {
    console.error("betaling-starten: koppelen mislukt", gekoppeld.error.code ?? "onbekend");
    await sluitAf(db, betalingId);
    return antwoord(502, { ok: false, fout: MELDING.betalen }, origin);
  }

  return antwoord(200, { ok: true, betaling_id: betalingId, checkout_url: aangemaakt.checkoutUrl }, origin);
});

// deno-lint-ignore no-explicit-any
async function sluitAf(db: any, betalingId: string) {
  const { error } = await db.rpc("betaling_start_mislukt", { p_betaling: betalingId });
  if (error) console.error("betaling-starten: afsluiten mislukt", error.code ?? "onbekend");
}

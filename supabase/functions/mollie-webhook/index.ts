// Edge Function "mollie-webhook": Mollie meldt dat de status van een betaling is veranderd.
// Mollie stuurt alleen `id=tr_...`, zonder status en zonder handtekening. Daarom halen we de betaling altijd zelf op
// bij Mollie en vertrouwen we nooit op wat er binnenkomt of op de terugkeer van de bezoeker.
// Antwoorden: 200 als we klaar zijn of als er niets te doen is (ook bij een onbekend id, zodat niets verraden wordt);
// 500 alleen bij een storing aan onze kant of bij Mollie, zodat Mollie het later opnieuw probeert (tot ongeveer 26 uur).
// Logs alleen met foutcodes. Leidraad: docs/2026-12-02-bouwplan-mollie.md (stap 3).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { haalMollieBetaling, leesMollieConfig, MOLLIE_ID_RE, mollieNaarCent, uitkomstVoor } from "../_gedeeld/mollie.ts";
import { leesMailConfig } from "../aanmelden/bedankmail.ts";
import { leesBevestiging, stuurBevestiging } from "./bevestigingsmail.ts";

const MAX_BODY = 1024;

const klaar = () => new Response("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
const opnieuw = () => new Response("later opnieuw", { status: 500, headers: { "Cache-Control": "no-store" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });

  let id: string | null = null;
  try {
    const tekst = await req.text();
    if (tekst.length > MAX_BODY) return new Response(null, { status: 413 });
    id = new URLSearchParams(tekst).get("id");
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!id || !MOLLIE_ID_RE.test(id)) return klaar();

  const env = (k: string) => Deno.env.get(k);
  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const mollie = leesMollieConfig(env);
  if (!supabaseUrl || !serviceKey || !mollie) {
    console.error("mollie-webhook: configuratie onvolledig");
    return opnieuw();
  }

  const opgehaald = await haalMollieBetaling(mollie, id);
  if (opgehaald.soort === "onbekend") return klaar();
  if (opgehaald.soort === "storing") {
    console.error("mollie-webhook: ophalen bij Mollie mislukt");
    return opnieuw();
  }

  const uitkomst = uitkomstVoor(opgehaald.betaling);
  if (!uitkomst) return klaar(); // open, pending of authorized: nog niets te doen
  const bedragCent = mollieNaarCent(opgehaald.betaling.amount);
  if (bedragCent === null) {
    console.error("mollie-webhook: bedrag onleesbaar");
    return klaar();
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const verwerkt = await db.rpc("betaling_verwerk_mollie", { p_mollie_id: id, p_uitkomst: uitkomst, p_bedrag_cent: bedragCent });
  if (verwerkt.error) {
    const code = verwerkt.error.code === "P0001" ? verwerkt.error.details : verwerkt.error.code;
    // Een spelregelfout (onbekende betaling, bedrag klopt niet) wordt niet beter door opnieuw te proberen.
    // `bedrag_klopt_niet` hoort nooit voor te komen; dan moet John het in de logs zien.
    console.error("mollie-webhook: verwerken mislukt", code ?? "onbekend");
    return verwerkt.error.code === "P0001" ? klaar() : opnieuw();
  }

  // Alleen bij de eerste overgang naar betaald: bevestigingsmail met de eigen link naar Mijn lessen.
  // Mislukt de mail, dan blijft de betaling gewoon verwerkt; opnieuw proberen via Mollie helpt niet, want een
  // tweede melding is niet meer "nieuw betaald".
  const d = verwerkt.data as Record<string, unknown> | null;
  if (d?.nieuw_betaald === true) {
    const mail = leesMailConfig(env);
    const siteUrl = env("SITE_URL");
    const bevestiging = leesBevestiging(d);
    if (!mail || !siteUrl) console.error("mollie-webhook: geen mailconfiguratie, bevestiging niet verstuurd");
    else if (!bevestiging) console.error("mollie-webhook: gegevens voor bevestiging onvolledig");
    else await stuurBevestiging(mail, bevestiging, siteUrl);
  }
  return klaar();
});

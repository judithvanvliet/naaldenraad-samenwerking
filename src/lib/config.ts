// Alleen publieke waarden. Geheime sleutels staan uitsluitend als Supabase Edge Function-secret.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";

/** Staat de agenda in het menu en op de startpagina? Uit te zetten met VITE_BOEKEN_ZICHTBAAR=false tot de livegang. */
export const BOEKEN_ZICHTBAAR = import.meta.env.VITE_BOEKEN_ZICHTBAAR !== "false";

export const AANMELD_URL = `${SUPABASE_URL}/functions/v1/aanmelden`;
export const BETALING_START_URL = `${SUPABASE_URL}/functions/v1/betaling-starten`;

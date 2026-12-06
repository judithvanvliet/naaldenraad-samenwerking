import { useEffect, useState } from "react";
import type { AuthError, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { onthoudCode } from "@/lib/boeken";

// Alles rond het ouderaccount: sessie, invoercontrole en foutmeldingen die niet verraden of een adres bestaat.

export const MIN_WACHTWOORD = 10;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const TELEFOON_RE = /^\+?[0-9][0-9 ()-]{8,18}[0-9]$/;
export const POSTCODE_RE = /^[0-9]{4} ?[A-Za-z]{2}$/;
export const ALGEMENE_FOUT = "Er ging iets mis. Probeer het later opnieuw.";
export const TE_VAAK = "Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.";

export type Profiel = {
  id: string;
  voornaam: string;
  achternaam: string;
  telefoon: string;
  straat_huisnummer: string | null;
  postcode: string | null;
  woonplaats: string | null;
};

export type Kind = { id: string; voornaam: string };

/** Huidige sessie; undefined zolang die nog geladen wordt. */
export function useSessie(): Session | null | undefined {
  const [sessie, setSessie] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessie(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((e, s) => {
      // Uitgelogd, op welke pagina ook: de link naar Mijn lessen blijft niet op het apparaat achter.
      if (e === "SIGNED_OUT") onthoudCode(null);
      setSessie(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);
  return sessie;
}

export function schoon(e: string): string {
  return e.trim().toLowerCase();
}

/** Een veilige plek om na het inloggen naartoe te gaan: alleen paden binnen de eigen site. */
export function veiligDoel(doel: string | null): string {
  // Alleen een pad op deze site: begint met één "/", daarna geen backslash, witruimte of tweede "/" vooraan.
  // Browsers lezen "/\evil.nl" en "/<tab>/evil.nl" als "//evil.nl" (open redirect).
  if (!doel || !/^\/(?![/\\])[A-Za-z0-9\-._~/?=&%]*$/.test(doel)) return "/account";
  return doel;
}

export function isTeVaak(error: AuthError | null): boolean {
  return !!error && error.status === 429;
}

async function sha1Hex(tekst: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(tekst));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Controleert een wachtwoord tegen de lijst van gelekte wachtwoorden (Have I Been Pwned, k-anonimiteit):
 * alleen de eerste 5 tekens van de SHA-1-hash gaan de deur uit, nooit het wachtwoord of de volledige hash.
 * Is de dienst niet bereikbaar, dan laten we het wachtwoord door (de lengte-eis blijft gelden).
 */
export async function isGelekt(wachtwoord: string): Promise<boolean> {
  try {
    const hash = await sha1Hex(wachtwoord);
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, {
      headers: { "Add-Padding": "true" },
      signal: ctrl.signal,
    }).finally(() => window.clearTimeout(timer));
    if (!res.ok) return false;
    const rest = hash.slice(5);
    return (await res.text()).split("\n").some((r) => {
      const [suffix, aantal] = r.trim().split(":");
      return suffix === rest && Number(aantal) > 0;
    });
  } catch {
    return false;
  }
}

/** Geeft een foutmelding terug of null als het wachtwoord bruikbaar is. */
export async function controleerWachtwoord(nieuw: string, herhaal: string): Promise<string | null> {
  if (nieuw.length < MIN_WACHTWOORD) return `Kies een wachtwoord van minstens ${MIN_WACHTWOORD} tekens.`;
  if (nieuw !== herhaal) return "De twee wachtwoorden zijn niet gelijk.";
  if (await isGelekt(nieuw)) {
    return "Dit wachtwoord komt voor in een lijst van uitgelekte wachtwoorden. Kies een ander, bijvoorbeeld een zin van een paar woorden.";
  }
  return null;
}

export const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white no-underline";
export const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
export const linkKnop = "cursor-pointer self-start border-0 bg-transparent p-0 font-semibold text-aubergine underline min-h-[44px]";

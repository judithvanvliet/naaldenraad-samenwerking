import { useEffect, useState } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

// Lesblokken op de publieke site. Bewust een kale fetch naar de REST-API in plaats van supabase-js:
// die bibliotheek blijft dan alleen in /beheer (apart geladen). RLS laat anon alleen zichtbare blokken zien.

export type Lesblok = {
  id: string;
  titel: string;
  tekst: string;
  foto_pad: string | null;
  foto_alt: string | null;
};

export const FOTO_BUCKET = "lesfotos";
export const MAX_BLOKKEN = 6;
export const MAX_TITEL = 40;
export const MAX_TEKST = 400;
export const MAX_ALT = 150;

/** In de proefversie staan foto's in de browser, en ziet Judith een wijziging uit het beheer meteen op de pagina. */
export const PROEF = import.meta.env.VITE_PROEF === "true";

export function fotoUrl(pad: string): string {
  if (PROEF) return (window as unknown as { proefFoto?: (pad: string) => string }).proefFoto?.(pad) ?? "";
  return `${SUPABASE_URL}/storage/v1/object/public/${FOTO_BUCKET}/${encodeURIComponent(pad)}`;
}

type Stand = { status: "laden" } | { status: "ok"; blokken: Lesblok[] } | { status: "fout" };

/** Alleen in ontwikkeling: ?testblokken=N toont N voorbeeldblokken, om de uitlijning te bekijken zonder database. */
function testblokken(): Lesblok[] | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const n = Number(new URLSearchParams(window.location.search).get("testblokken"));
  if (!Number.isInteger(n) || n < 0 || n > MAX_BLOKKEN || window.location.search.indexOf("testblokken") < 0) return null;
  const titels = ["De basis", "Werken aan je eigen project", "Upcycling", "Kids Studio", "Patroontekenen", "Kleding maken voor jezelf en je kinderen"];
  return Array.from({ length: n }, (_, i) => ({
    id: String(i),
    titel: titels[i],
    tekst: "Voorbeeldtekst voor dit lesblok. Kleine groepen, gezellig aan de naaitafel, en hulp waar je die nodig hebt.",
    foto_pad: null,
    foto_alt: null,
  }));
}

let verzoek: Promise<Lesblok[]> | null = null;

function haalLesblokken(): Promise<Lesblok[]> {
  if (!verzoek || PROEF) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    const url = `${SUPABASE_URL}/rest/v1/lesblokken?select=id,titel,tekst,foto_pad,foto_alt&zichtbaar=eq.true&order=volgorde.asc`;
    verzoek = fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" }, signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error("lesblokken");
        return res.json() as Promise<Lesblok[]>;
      })
      .then((rijen) => (Array.isArray(rijen) ? rijen.slice(0, MAX_BLOKKEN) : []))
      .catch((e) => {
        verzoek = null; // volgende keer opnieuw proberen
        throw e;
      })
      .finally(() => window.clearTimeout(timer));
  }
  return verzoek;
}

/** Zichtbare lesblokken; één verzoek per paginabezoek, gedeeld door de lessen en de interesse-vinkjes. */
export function useLesblokken(): Stand {
  const [stand, setStand] = useState<Stand>(() => {
    const t = testblokken();
    return t ? { status: "ok", blokken: t } : { status: "laden" };
  });

  useEffect(() => {
    if (stand.status !== "laden") return;
    let actief = true;
    haalLesblokken().then(
      (blokken) => actief && setStand({ status: "ok", blokken }),
      () => actief && setStand({ status: "fout" }),
    );
    return () => {
      actief = false;
    };
  }, [stand.status]);

  return stand;
}

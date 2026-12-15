import { useEffect, useState } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { PROEF } from "@/lib/lesblokken";

// Fotostrook onder de lesblokken. Net als de lesblokken een kale fetch (supabase-js blijft in /beheer).
// RLS laat anon alleen zichtbare foto's zien.

export type Sitefoto = { id: string; foto_pad: string; foto_alt: string };

export const MAX_FOTOS = 12;

type Stand = { status: "laden" } | { status: "ok"; fotos: Sitefoto[] } | { status: "fout" };

/** Alleen in ontwikkeling: ?testfotos=N toont N voorbeeldfoto's (de twee startfoto's uit de lokale bucket, om en om). */
function testfotos(): Sitefoto[] | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const p = new URLSearchParams(window.location.search).get("testfotos");
  const n = Number(p);
  if (p === null || !Number.isInteger(n) || n < 0 || n > MAX_FOTOS) return null;
  return Array.from({ length: n }, (_, i) => ({
    id: String(i),
    foto_pad: `5f0d7a10-0000-4000-8000-00000000000${(i % 2) + 1}.webp`,
    foto_alt: `Voorbeeldfoto ${i + 1}`,
  }));
}

let verzoek: Promise<Sitefoto[]> | null = null;

function haalSitefotos(): Promise<Sitefoto[]> {
  if (!verzoek || PROEF) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 8000);
    const url = `${SUPABASE_URL}/rest/v1/sitefotos?select=id,foto_pad,foto_alt&zichtbaar=eq.true&order=volgorde.asc`;
    verzoek = fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" }, signal: ctrl.signal })
      .then((res) => {
        if (!res.ok) throw new Error("sitefotos");
        return res.json() as Promise<Sitefoto[]>;
      })
      .then((rijen) => (Array.isArray(rijen) ? rijen.slice(0, MAX_FOTOS) : []))
      .catch((e) => {
        verzoek = null;
        throw e;
      })
      .finally(() => window.clearTimeout(timer));
  }
  return verzoek;
}

export function useSitefotos(): Stand {
  const [stand, setStand] = useState<Stand>(() => {
    const t = testfotos();
    return t ? { status: "ok", fotos: t } : { status: "laden" };
  });

  useEffect(() => {
    if (stand.status !== "laden") return;
    let actief = true;
    haalSitefotos().then(
      (fotos) => actief && setStand({ status: "ok", fotos }),
      () => actief && setStand({ status: "fout" }),
    );
    return () => {
      actief = false;
    };
  }, [stand.status]);

  return stand;
}

import { useEffect, useState } from "react";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";
import { CURSUSINFO, type Cursusinfo } from "@/lib/cursusinfo";

// De beschrijvingen op /cursussen. Judith past ze aan in het beheer (tabel cursusteksten, migratie 20261215000100).
// De vaste teksten in cursusinfo.ts staan er meteen en blijven staan als de database niet antwoordt.

export type Cursustekst = {
  id: string;
  titel: string;
  opzet: string;
  voor_wie: string;
  inbegrepen: string;
  /** Platte tekst; een lege regel begint een nieuwe alinea. */
  tekst: string;
  boeken_tekst: string | null;
  boeken_knop: string | null;
  boeken_url: string | null;
};

export const TEKST_KOLOMMEN = "id,titel,opzet,voor_wie,inbegrepen,tekst,boeken_tekst,boeken_knop,boeken_url";
const VAST = CURSUSINFO.filter((c) => !c.verborgen);

const naarInfo = (t: Cursustekst): Cursusinfo => ({
  id: t.id,
  titel: t.titel,
  opzet: t.opzet,
  voorWie: t.voor_wie,
  inbegrepen: t.inbegrepen,
  alineas: t.tekst
    .split(/\n\s*\n/)
    .map((a) => a.trim())
    .filter(Boolean),
  ...(t.boeken_url && t.boeken_knop ? { boeken: { tekst: t.boeken_tekst ?? "", knop: t.boeken_knop, url: t.boeken_url } } : {}),
});

async function haal(): Promise<Cursusinfo[]> {
  const url = `${SUPABASE_URL}/rest/v1/cursusteksten?select=${TEKST_KOLOMMEN}&zichtbaar=eq.true&order=volgorde.asc`;
  const res = await fetch(url, { headers: { apikey: SUPABASE_ANON_KEY, Accept: "application/json" }, signal: AbortSignal.timeout?.(8000) });
  if (!res.ok) throw new Error("cursusteksten");
  const rijen = (await res.json()) as Cursustekst[];
  if (!Array.isArray(rijen) || rijen.length === 0) throw new Error("cursusteksten leeg");
  return rijen.map(naarInfo);
}

export function useCursussen(): Cursusinfo[] {
  const [lijst, setLijst] = useState(VAST);
  useEffect(() => {
    let actief = true;
    haal().then(
      (l) => actief && setLijst(l),
      () => undefined,
    );
    return () => {
      actief = false;
    };
  }, []);
  return lijst;
}

/** Waar je deze les of cursus boekt: meteen het goede deel van de boekpagina. */
export const boekLink = (id: string) => (id === "kids-studio" || id === "eigen-project" ? `/boeken?aanbod=${id}` : "/boeken?deel=cursus");

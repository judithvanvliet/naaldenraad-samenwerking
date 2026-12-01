import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useNoindex } from "@/lib/noindex";
import { LESLOCATIE, datum, tijdvak } from "@/lib/boekmodule";
import type { RoosterMoment } from "@/components/beheer/Rooster";

/** Presentielijst om af te drukken: alleen voor- en achternaam, geen telefoon of e-mail. */
const Afdruk = () => {
  useNoindex("Presentielijst – Naald&Raad");
  const { id = "" } = useParams();
  const [m, setM] = useState<RoosterMoment | null | undefined>(undefined);

  useEffect(() => {
    supabase.rpc("beheer_rooster").then(({ data, error }) => {
      if (error) return setM(null);
      setM(((data as RoosterMoment[]) ?? []).find((r) => r.id === id) ?? null);
    });
  }, [id]);

  if (m === undefined) return <p className="p-6">Laden…</p>;
  if (m === null) {
    return (
      <main className="p-6">
        <p>Deze lijst is niet beschikbaar. Log in op het <Link to="/beheer">beheer</Link>.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[680px] bg-white p-8 text-black">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link to="/beheer" className="font-semibold">← Terug naar het beheer</Link>
        <button type="button" onClick={() => window.print()} className="knop-primair cursor-pointer border-0">Afdrukken</button>
      </div>
      <h1 className="m-0 font-kop text-3xl font-medium">{m.les}</h1>
      <p className="m-0 mt-1">{datum(m.begint_op)}, {tijdvak(m.begint_op, m.duur_minuten)} · {LESLOCATIE}</p>
      <ol className="mt-6 flex flex-col gap-3 pl-6 text-lg">
        {m.deelnemers.map((d) => (
          <li key={d.boeking_id}>{d.voornaam} {d.achternaam}</li>
        ))}
      </ol>
    </main>
  );
};

export default Afdruk;

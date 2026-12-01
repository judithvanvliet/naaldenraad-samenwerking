import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Kader from "@/components/account/Kader";
import { supabase } from "@/integrations/supabase/client";
import { fotoUrl, type Lesblok } from "@/lib/lesblokken";
import { LESLOCATIE, datum, haalAanbod, tijdvak, type Lesmoment } from "@/lib/boekmodule";
import { kaart } from "@/lib/account";

/** Eén lestype: de uitleg uit het beheer en direct daaronder de data waarop je je kunt aanmelden. */
const Les = () => {
  const { id = "" } = useParams();
  const [blok, setBlok] = useState<Lesblok | null | undefined>(undefined);
  const [data, setData] = useState<Lesmoment[] | null>(null);
  const [fout, setFout] = useState(false);

  useEffect(() => {
    let actief = true;
    Promise.all([
      supabase.from("lesblokken").select("id, titel, tekst, foto_pad, foto_alt").eq("id", id).eq("zichtbaar", true).maybeSingle(),
      haalAanbod(id),
    ]).then(([b, a]) => {
      if (!actief) return;
      if (b.error) return setFout(true);
      setBlok((b.data as Lesblok) ?? null);
      setData(a);
    }, () => actief && setFout(true));
    return () => {
      actief = false;
    };
  }, [id]);

  if (fout) return <Kader titel="Lessen"><p role="alert" className="m-0">Het lesaanbod kon niet geladen worden. Probeer het later opnieuw.</p></Kader>;
  if (blok === undefined) return <Kader titel="Lessen"><p className="m-0">Laden…</p></Kader>;
  if (blok === null) {
    return (
      <Kader titel="Lessen">
        <p className="m-0">Deze les bestaat niet (meer). <Link to="/#lessen" reloadDocument>Bekijk alle lessen</Link>.</p>
      </Kader>
    );
  }

  return (
    <Kader titel={blok.titel}>
      <article className={`${kaart} flex flex-col gap-4 overflow-hidden`}>
        {blok.foto_pad && (
          <img src={fotoUrl(blok.foto_pad)} alt={blok.foto_alt ?? ""} width={1600} height={1067} className="-mx-6 -mt-6 block aspect-[3/2] h-auto w-[calc(100%+3rem)] max-w-none object-cover sm:-mx-8 sm:-mt-8 sm:w-[calc(100%+4rem)]" />
        )}
        <p className="m-0 whitespace-pre-line">{blok.tekst}</p>
      </article>

      <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-data">
        <h2 id="kop-data" className="kop-h2">Data</h2>
        <p className="m-0 text-gedempt">Alle lessen zijn bij {LESLOCATIE}.</p>
        {data && data.length === 0 && <p className="m-0">Er staan nog geen data open. Houd de nieuwsbrief in de gaten.</p>}
        {data && data.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {data.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-roze px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-semibold">{m.les}</span>
                  <span className="capitalize-first">{datum(m.begint_op)}, {tijdvak(m.begint_op, m.duur_minuten)}</span>
                  {m.toelichting && <span className="text-gedempt">{m.toelichting}</span>}
                  <span className="text-gedempt">{m.vrij === 0 ? "Vol" : m.vrij === 1 ? "Nog 1 plek vrij" : `Nog ${m.vrij} plekken vrij`}</span>
                </div>
                {m.vrij > 0 && <Link to={`/boeken/${m.id}`} className="knop-primair">Aanmelden</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Kader>
  );
};

export default Les;

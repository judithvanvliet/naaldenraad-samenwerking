import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { dagEnTijd, datum } from "@/lib/boeken";

// Wat iemand bij Naald&Raad heeft staan, vanuit een mail te openen (overleg Judith 15-12).

type Kaart = {
  email: string;
  naam: string | null;
  telefoon: string | null;
  account: boolean;
  kinderen: string[];
  aangemeld_op: string | null;
  interesses: string[];
  kaarten: { naam: string; saldo: number; strippen_totaal: number; geldig_tot: string }[];
  lessen: { les: string; begint_op: string; betaalwijze: string; kind: string | null }[];
};

const Klantkaart = ({ email }: { email: string }) => {
  const [k, setK] = useState<Kaart | null>(null);
  const [fout, setFout] = useState(false);
  useEffect(() => {
    let actief = true;
    supabase.rpc("beheer_klantkaart", { p_email: email }).then(({ data, error }) => {
      if (!actief) return;
      if (error || !data) setFout(true);
      else setK(data as unknown as Kaart);
    });
    return () => {
      actief = false;
    };
  }, [email]);

  if (fout) return <p role="alert" className="m-0 font-semibold text-fout">De gegevens laden niet. Probeer het later opnieuw.</p>;
  if (!k) return <p className="m-0 text-gedempt">Laden…</p>;
  const niets = k.kaarten.length === 0 && k.lessen.length === 0;
  return (
    <section aria-label={`Gegevens van ${k.naam ?? k.email}`} className="flex flex-col gap-3 rounded-2xl border border-roze bg-white p-4">
      <div className="flex flex-col">
        <span className="text-[1.0625rem] font-bold">{k.naam ?? "Naam onbekend"}</span>
        <span className="text-gedempt">{k.account ? "Heeft een account" : "Heeft geen account"}</span>
      </div>
      <dl className="m-0 grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
        {k.telefoon && (
          <>
            <dt className="font-semibold">Telefoon</dt>
            <dd className="m-0"><a href={`tel:${k.telefoon.replace(/[^\d+]/g, "")}`}>{k.telefoon}</a></dd>
          </>
        )}
        {k.kinderen.length > 0 && (
          <>
            <dt className="font-semibold">Kinderen</dt>
            <dd className="m-0">{k.kinderen.join(", ")}</dd>
          </>
        )}
        {k.kaarten.map((c, i) => (
          <div key={i} className="contents">
            <dt className="font-semibold">Strippenkaart</dt>
            <dd className="m-0">
              {c.naam}, {c.saldo} van {c.strippen_totaal} over, geldig tot en met {datum(c.geldig_tot)}
            </dd>
          </div>
        ))}
        {k.lessen.length > 0 && (
          <>
            <dt className="font-semibold">Komende lessen</dt>
            <dd className="m-0">
              <ul className="m-0 list-none p-0">
                {k.lessen.map((l, i) => (
                  <li key={i}>
                    {l.les}, {dagEnTijd(l.begint_op)}
                    {l.kind && ` (${l.kind})`}
                  </li>
                ))}
              </ul>
            </dd>
          </>
        )}
        {k.aangemeld_op && (
          <>
            <dt className="font-semibold">Aangemeld via de site</dt>
            <dd className="m-0">
              {datum(k.aangemeld_op)}
              {k.interesses.length > 0 && `, interesse in ${k.interesses.join(", ")}`}
            </dd>
          </>
        )}
      </dl>
      {niets && <p className="m-0 text-gedempt">Er staan geen lessen of strippenkaarten open.</p>}
    </section>
  );
};

export default Klantkaart;

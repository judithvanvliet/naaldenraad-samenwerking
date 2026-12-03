import type { ReactNode } from "react";
import { dag, euro, tijdvak, type Lesmoment } from "@/lib/boeken";
import { cn } from "@/lib/utils";

/** De agenda, gegroepeerd per dag. Wat er per les te doen is, bepaalt de pagina via `actie`. */
const Agenda = ({ lessen, actie, leeg }: { lessen: Lesmoment[]; actie: (les: Lesmoment) => ReactNode; leeg?: string }) => {
  if (lessen.length === 0) return <p className="m-0 text-gedempt">{leeg ?? "Er staan nog geen lessen in de agenda."}</p>;

  const dagen: { naam: string; lessen: Lesmoment[] }[] = [];
  for (const les of lessen) {
    const naam = dag(les.begint_op);
    const laatste = dagen[dagen.length - 1];
    if (laatste && laatste.naam === naam) laatste.lessen.push(les);
    else dagen.push({ naam, lessen: [les] });
  }

  return (
    <ol className="m-0 flex list-none flex-col gap-4 p-0">
      {dagen.map((d) => (
        <li key={d.naam} className="flex flex-col gap-2">
          <h3 className="m-0 text-[0.9375rem] font-bold uppercase tracking-[0.06em] text-gedempt">{d.naam}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {d.lessen.map((les) => {
              const vol = les.vrij === 0;
              return (
                <li key={les.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-roze bg-creme p-4">
                  <div className="flex min-w-[12rem] flex-1 flex-col">
                    <span className="font-bold text-aubergine">{les.les}</span>
                    <span className="text-gedempt">
                      {tijdvak(les.begint_op, les.duur_minuten)} · {les.prijs_cent === 0 ? "Gratis" : euro(les.prijs_cent)}
                      {les.strip_geldig ? " of 1 strip" : ""}
                    </span>
                    <span className={cn("text-[0.9375rem] font-semibold", vol ? "text-fout" : "text-aubergine")}>
                      {vol ? "Vol" : les.vrij === 1 ? "Nog 1 plek" : `Nog ${les.vrij} plekken`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">{actie(les)}</div>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );
};

export default Agenda;

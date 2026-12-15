import { useEffect, useRef, useState, type ReactNode } from "react";
import { dag, datumDelen, euro, tijdvak, type Lesmoment } from "@/lib/boeken";
import { cn } from "@/lib/utils";

type Dag = { naam: string; eerste: string; lessen: Lesmoment[] };

/** Volgt een media query, zodat breed scherm en telefoon elk hun eigen opbouw krijgen. */
const useMedia = (query: string) => {
  const [past, setPast] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const wissel = () => setPast(mq.matches);
    wissel();
    mq.addEventListener("change", wissel);
    return () => mq.removeEventListener("change", wissel);
  }, [query]);
  return past;
};

const perDag = (lessen: Lesmoment[]) => {
  const dagen: Dag[] = [];
  for (const les of lessen) {
    const naam = dag(les.begint_op);
    const laatste = dagen[dagen.length - 1];
    if (laatste && laatste.naam === naam) laatste.lessen.push(les);
    else dagen.push({ naam, eerste: les.begint_op, lessen: [les] });
  }
  return dagen;
};

/** Welke lessen er die dag zijn, zonder dubbele namen: "Proefworkshop kinderen (2×)". */
const samenvatting = (lessen: Lesmoment[]) => {
  const tel = new Map<string, number>();
  for (const l of lessen) tel.set(l.les, (tel.get(l.les) ?? 0) + 1);
  return [...tel].map(([naam, n]) => (n > 1 ? `${naam} (${n}×)` : naam)).join(", ");
};

const LesRegel = ({ les, actie }: { les: Lesmoment; actie: (les: Lesmoment) => ReactNode }) => {
  const vol = les.vrij === 0;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border border-roze bg-creme p-4">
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
};

const LessenVanDag = ({ d, actie }: { d: Dag; actie: (les: Lesmoment) => ReactNode }) => (
  <ul aria-label={`Lessen op ${d.naam}`} className="m-0 flex list-none flex-col gap-2 p-0">
    {d.lessen.map((les) => (
      <LesRegel key={les.id} les={les} actie={actie} />
    ))}
  </ul>
);

/** Datumtegel met weekdag, dag en maand, de lessen van die dag in het kort, en een bolletje met het aantal lessen. */
const DagKnop = ({
  d,
  open,
  breed,
  onKies,
  onHover,
}: {
  d: Dag;
  open: boolean;
  breed: boolean;
  onKies: () => void;
  onHover?: () => void;
}) => {
  const { weekdag, nummer, maand } = datumDelen(d.eerste);
  const n = d.lessen.length;
  return (
    <button
      type="button"
      aria-expanded={breed ? undefined : open}
      aria-pressed={breed ? open : undefined}
      aria-controls={`dag-${d.eerste}`}
      onClick={onKies}
      onMouseEnter={onHover}
      className={cn(
        "flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] p-2 pr-3 text-left transition-colors",
        open ? "border-aubergine bg-aubergine text-white" : "border-roze bg-creme text-aubergine hover:border-aubergine",
      )}
      style={{ font: "inherit" }}
    >
      <span aria-hidden="true" className={cn("flex w-12 shrink-0 flex-col items-center rounded-xl py-1 leading-tight", open ? "bg-white/15" : "bg-white")}>
        <span className="text-[0.75rem] font-semibold uppercase tracking-[0.06em]">{weekdag}</span>
        <span className="text-[1.25rem] font-bold">{nummer}</span>
        <span className="text-[0.75rem]">{maand}</span>
      </span>
      {/* De datum staat al in de tegel; hier welke lessen er die dag zijn. */}
      <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold leading-snug [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden">
        <span className="sr-only">{d.naam}: </span>
        {samenvatting(d.lessen)}
      </span>
      <span
        className={cn(
          "flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-[0.875rem] font-bold",
          open ? "bg-white text-aubergine" : "bg-magenta text-white",
        )}
      >
        {n}
        <span className="sr-only">{n === 1 ? " les" : " lessen"}</span>
      </span>
      {!breed && (
        <span aria-hidden="true" className={cn("shrink-0 text-[1.1rem] transition-transform", open && "rotate-180")}>
          ▾
        </span>
      )}
    </button>
  );
};

/**
 * De agenda als lijst van data. Elke datum heeft een bolletje met het aantal lessen.
 * Op een breed scherm staan de lessen van de gekozen datum ernaast; met de muis erover kies je al een datum.
 * Op een telefoon vouwt een datum open onder de knop.
 * Met `plat` staat alles open onder elkaar, voor een korte keuzelijst zoals bij verzetten.
 */
const Agenda = ({
  lessen,
  actie,
  leeg,
  plat,
}: {
  lessen: Lesmoment[];
  actie: (les: Lesmoment) => ReactNode;
  leeg?: string;
  plat?: boolean;
}) => {
  const breed = useMedia("(min-width: 768px)");
  const dagen = perDag(lessen);
  const [actief, setActief] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(() => new Set(dagen[0] ? [dagen[0].naam] : []));
  const wacht = useRef<number>();

  useEffect(() => () => window.clearTimeout(wacht.current), []);

  if (lessen.length === 0) return <p className="m-0 text-gedempt">{leeg ?? "Er staan nog geen lessen in de agenda."}</p>;

  if (plat) {
    return (
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {dagen.map((d) => (
          <li key={d.naam} className="flex flex-col gap-2">
            <h3 className="m-0 text-[0.9375rem] font-bold uppercase tracking-[0.06em] text-gedempt">{d.naam}</h3>
            <LessenVanDag d={d} actie={actie} />
          </li>
        ))}
      </ol>
    );
  }

  if (breed) {
    const gekozen = dagen.find((d) => d.naam === actief) ?? dagen[0];
    const kies = (naam: string) => {
      window.clearTimeout(wacht.current);
      setActief(naam);
    };
    // Alleen een muis geeft mouseenter zonder klik. Een korte pauze voordat de muis kiest, zodat een schuine beweging naar de lessen niet onderweg een andere datum pakt.
    const hover = (naam: string) => {
      window.clearTimeout(wacht.current);
      wacht.current = window.setTimeout(() => setActief(naam), 140);
    };
    return (
      <div className="grid grid-cols-[minmax(14rem,16rem)_1fr] items-start gap-4">
        <ol aria-label="Data" className="m-0 flex list-none flex-col gap-2 p-0" onMouseLeave={() => window.clearTimeout(wacht.current)}>
          {dagen.map((d) => (
            <li key={d.naam}>
              <DagKnop d={d} breed open={d === gekozen} onKies={() => kies(d.naam)} onHover={() => hover(d.naam)} />
            </li>
          ))}
        </ol>
        <section id={`dag-${gekozen.eerste}`} aria-labelledby="agenda-dagkop" className="sticky top-4 flex flex-col gap-2">
          <h3 id="agenda-dagkop" className="m-0 text-[0.9375rem] font-bold uppercase tracking-[0.06em] text-gedempt">
            {gekozen.naam}
          </h3>
          <LessenVanDag d={gekozen} actie={actie} />
        </section>
      </div>
    );
  }

  const wissel = (naam: string) =>
    setOpen((oud) => {
      const nieuw = new Set(oud);
      if (nieuw.has(naam)) nieuw.delete(naam);
      else nieuw.add(naam);
      return nieuw;
    });

  return (
    <ol aria-label="Data" className="m-0 flex list-none flex-col gap-2 p-0">
      {dagen.map((d) => {
        const isOpen = open.has(d.naam);
        return (
          <li key={d.naam} className="flex flex-col gap-2">
            <DagKnop d={d} breed={false} open={isOpen} onKies={() => wissel(d.naam)} />
            {isOpen && (
              <div id={`dag-${d.eerste}`} className="pb-2">
                <LessenVanDag d={d} actie={actie} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
};

export default Agenda;

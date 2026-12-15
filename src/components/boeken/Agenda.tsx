import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { euro, tijd, tijdvak, type AgendaItem } from "@/lib/boeken";
import {
  STIJL,
  WEEKDAGEN,
  dagMaand,
  dagTekst,
  eersteVanMaand,
  maandagVan,
  maandTitel,
  plusDagen,
  plusMaanden,
  sleutel,
} from "@/lib/kalender";
import { cn } from "@/lib/utils";

// De agenda voor klanten, met dezelfde opzet als de kalender in het beheer (overleg Judith 15-12).
// Breed scherm: een maand of een week, met de lessen van de gekozen dag eronder.
// Telefoon: per maand een lijst van dagen die je openklapt.

type Dag = { sleutel: string; items: AgendaItem[] };
type Actie = (item: AgendaItem) => ReactNode;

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

const perDag = (items: AgendaItem[]) => {
  const dagen: Dag[] = [];
  for (const item of items) {
    const s = sleutel(item.begint_op);
    const laatste = dagen[dagen.length - 1];
    if (laatste?.sleutel === s) laatste.items.push(item);
    else dagen.push({ sleutel: s, items: [item] });
  }
  return dagen;
};

/** Welke lessen er die dag zijn, zonder dubbele namen: "Proefworkshop kinderen (2×)". */
const samenvatting = (items: AgendaItem[]) => {
  const tel = new Map<string, number>();
  for (const l of items) tel.set(l.naam, (tel.get(l.naam) ?? 0) + 1);
  return [...tel].map(([naam, n]) => (n > 1 ? `${naam} (${n}×)` : naam)).join(", ");
};

const plekken = (vrij: number) => (vrij === 0 ? "Vol" : vrij === 1 ? "Nog 1 plek" : `Nog ${vrij} plekken`);

const prijs = (item: AgendaItem) =>
  item.soort === "cursus"
    ? `${euro(item.cursus.prijs_cent)} voor de hele cursus`
    : `${item.les.prijs_cent === 0 ? "Gratis" : euro(item.les.prijs_cent)}${item.les.strip_geldig ? " of 1 strip" : ""}`;

const LesRegel = ({ item, actie, gekozen }: { item: AgendaItem; actie: Actie; gekozen?: boolean }) => (
  <li
    id={`agenda-${item.id}`}
    tabIndex={-1}
    className={cn(
      "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl border bg-creme p-4",
      gekozen ? "border-magenta ring-1 ring-magenta" : "border-roze",
    )}
  >
    <div className="flex min-w-[12rem] flex-1 flex-col">
      <span className="flex items-center gap-2 font-bold text-aubergine">
        <span aria-hidden="true" className={cn("h-3 w-3 shrink-0 rounded-full", STIJL[item.soort].stip)} />
        {item.naam}
      </span>
      {item.soort === "cursus" && (
        <span className="text-gedempt">
          Cursus, les {item.nummer} van {item.cursus.lessen.length}
        </span>
      )}
      <span className="text-gedempt">
        {tijdvak(item.begint_op, item.duur_minuten)} · {prijs(item)}
      </span>
      <span className={cn("text-[0.9375rem] font-semibold", item.vrij === 0 ? "text-fout" : "text-aubergine")}>{plekken(item.vrij)}</span>
    </div>
    <div className="flex flex-wrap gap-2">{actie(item)}</div>
  </li>
);

const LessenVanDag = ({ d, actie, gekozen }: { d: Dag; actie: Actie; gekozen?: string | null }) => (
  <ul aria-label={`Lessen op ${dagTekst(d.sleutel)}`} className="m-0 flex list-none flex-col gap-2 p-0">
    {d.items.map((item) => (
      <LesRegel key={item.id} item={item} actie={actie} gekozen={item.id === gekozen} />
    ))}
  </ul>
);

const knopRond =
  "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 text-[0.9375rem] font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-aubergine";

const Legenda = ({ items }: { items: AgendaItem[] }) => {
  const soorten = (["volwassenen", "kinderen", "cursus"] as const).filter((s) => items.some((i) => i.soort === s));
  if (soorten.length < 2) return null;
  return (
    <ul aria-label="Legenda" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[0.9375rem]">
      {soorten.map((s) => (
        <li key={s} className="flex items-center gap-2">
          <span aria-hidden="true" className={cn("h-3.5 w-3.5 rounded-full", STIJL[s].stip)} />
          {STIJL[s].naam}
        </li>
      ))}
    </ul>
  );
};

/** Zet een les in beeld en geeft hem de focus, zodat ook een schermlezer daar verder leest. */
const naarLes = (id: string) =>
  requestAnimationFrame(() => {
    const el = document.getElementById(`agenda-${id}`);
    if (!el) return;
    const rustig = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ behavior: rustig ? "auto" : "smooth", block: "center" });
  });

type Props = {
  items: AgendaItem[];
  actie: Actie;
  leeg?: string;
  /** Alles open onder elkaar, voor een korte keuzelijst zoals bij verzetten. */
  plat?: boolean;
  /** Open op deze les, bijvoorbeeld na een klik in de agenda van het account. */
  start?: string | null;
  /** Een cursus aangeklikt in de kalender. Zonder deze functie opent een cursusles net als elke andere les. */
  onCursus?: (item: Extract<AgendaItem, { soort: "cursus" }>) => void;
};

const Agenda = ({ items, actie, leeg, plat, start, onCursus }: Props) => {
  const breed = useMedia("(min-width: 768px)");
  const dagen = useMemo(() => perDag(items), [items]);

  if (items.length === 0) return <p className="m-0 text-gedempt">{leeg ?? "Er staan nog geen lessen in de agenda."}</p>;

  if (plat) {
    return (
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {dagen.map((d) => (
          <li key={d.sleutel} className="flex flex-col gap-2">
            <h3 className="m-0 text-[0.9375rem] font-bold uppercase tracking-[0.06em] text-gedempt">{dagTekst(d.sleutel)}</h3>
            <LessenVanDag d={d} actie={actie} />
          </li>
        ))}
      </ol>
    );
  }
  return breed ? (
    <Kalender dagen={dagen} items={items} actie={actie} start={start} onCursus={onCursus} />
  ) : (
    <Daglijst dagen={dagen} actie={actie} start={start} />
  );
};

// ---------------------------------------------------------------------------------------------
// Breed scherm: maand of week
// ---------------------------------------------------------------------------------------------
const Kalender = ({ dagen, items, actie, start, onCursus }: { dagen: Dag[] } & Pick<Props, "items" | "actie" | "start" | "onCursus">) => {
  const startles = items.find((i) => i.id === start);
  const eerste = dagen[0].sleutel;
  const laatste = dagen[dagen.length - 1].sleutel;
  const [weergave, setWeergave] = useState<"maand" | "week">("maand");
  const [gekozenDag, setGekozenDag] = useState(startles ? sleutel(startles.begint_op) : eerste);
  const [gekozenLes, setGekozenLes] = useState<string | null>(startles?.id ?? null);
  // Een dag in de maand of week die in beeld is.
  const [anker, setAnker] = useState(gekozenDag);
  const raster = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (startles) naarLes(startles.id);
    // Alleen bij het openen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const perSleutel = useMemo(() => new Map(dagen.map((d) => [d.sleutel, d])), [dagen]);
  const vandaag = sleutel(new Date());

  const inWeek = weergave === "week";
  const begin = inWeek ? maandagVan(anker) : eersteVanMaand(anker);
  const volgende = inWeek ? plusDagen(begin, 7) : plusMaanden(begin, 1);
  const vorige = inWeek ? plusDagen(begin, -7) : plusMaanden(begin, -1);
  const aantal = inWeek ? 7 : new Date(Date.parse(`${volgende}T12:00:00Z`) - 86_400_000).getUTCDate();
  const inBeeld = Array.from({ length: aantal }, (_, i) => plusDagen(begin, i));
  const leegVooraf = inWeek ? 0 : (new Date(`${begin}T12:00:00Z`).getUTCDay() + 6) % 7;
  const titel = inWeek ? `${dagMaand(begin)} tot en met ${dagMaand(plusDagen(begin, 6))}` : maandTitel(begin);

  /** Bladeren, en meteen de eerste dag met een les kiezen, zodat er onder de kalender altijd iets bij past. */
  const toon = (nieuwBegin: string, week: boolean) => {
    const eind = week ? plusDagen(nieuwBegin, 7) : plusMaanden(nieuwBegin, 1);
    const d = dagen.find((x) => x.sleutel >= nieuwBegin && x.sleutel < eind);
    setAnker(d?.sleutel ?? nieuwBegin);
    setGekozenDag(d?.sleutel ?? nieuwBegin);
    setGekozenLes(null);
  };
  const wisselWeergave = (w: "maand" | "week") => {
    setWeergave(w);
    setAnker(gekozenDag);
  };
  const kiesDag = (d: string) => {
    setGekozenDag(d);
    setGekozenLes(null);
  };
  const kiesLes = (item: AgendaItem) => {
    if (item.soort === "cursus" && onCursus) return onCursus(item);
    setGekozenDag(sleutel(item.begint_op));
    setGekozenLes(item.id);
    naarLes(item.id);
  };

  // Pijltjestoetsen verplaatsen de focus tussen de dagen, net als in een gewone agenda.
  const opToets = (e: KeyboardEvent<HTMLButtonElement>, d: string) => {
    const stap = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!stap) return;
    const knop = raster.current?.querySelector<HTMLButtonElement>(`[data-dag="${plusDagen(d, stap)}"]`);
    if (!knop) return;
    e.preventDefault();
    knop.focus();
  };

  const dag = perSleutel.get(gekozenDag);
  const heeftLessen = inBeeld.some((d) => perSleutel.has(d));

  return (
    <div data-testid="agenda-kalender" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p aria-live="polite" data-testid="agenda-titel" className="m-0 font-kop text-2xl font-medium text-magenta first-letter:uppercase">{titel}</p>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Weergave" className="flex rounded-full border-[1.5px] border-aubergine p-[2px]">
            {(["maand", "week"] as const).map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={weergave === w}
                onClick={() => wisselWeergave(w)}
                className={cn(
                  "min-h-[40px] cursor-pointer rounded-full border-0 px-4 text-[0.9375rem] font-semibold",
                  weergave === w ? "bg-aubergine text-white" : "bg-transparent text-aubergine hover:bg-roze",
                )}
              >
                {w === "maand" ? "Maand" : "Week"}
              </button>
            ))}
          </div>
          <button type="button" disabled={begin <= eerste} onClick={() => toon(vorige, inWeek)} aria-label={inWeek ? "Vorige week" : "Vorige maand"} className={knopRond}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" disabled={volgende > laatste} onClick={() => toon(volgende, inWeek)} aria-label={inWeek ? "Volgende week" : "Volgende maand"} className={knopRond}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>

      <div ref={raster} className="grid grid-cols-7 gap-1">
        {WEEKDAGEN.map((w) => (
          <div key={w} aria-hidden="true" className="pb-1 text-center text-[0.8125rem] font-bold uppercase tracking-wide text-gedempt">{w}</div>
        ))}
        {Array.from({ length: leegVooraf }, (_, i) => <div key={`leeg-${i}`} aria-hidden="true" />)}
        {inBeeld.map((d) => {
          const van = perSleutel.get(d)?.items ?? [];
          const isGekozen = d === gekozenDag;
          const rand = isGekozen ? "border-aubergine" : d === vandaag ? "border-magenta" : "border-transparent";
          const cijfer = (
            <span
              className={cn(
                "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[0.875rem] font-bold leading-none",
                d === vandaag ? "bg-magenta text-white" : van.length === 0 ? "text-gedempt" : "text-aubergine",
              )}
            >
              {Number(d.slice(8))}
            </span>
          );
          // Een dag zonder lessen is geen knop: daar valt niets te kiezen.
          if (van.length === 0) {
            return <div key={d} className={cn("rounded-lg border-2 bg-creme/50 p-1", inWeek ? "min-h-[150px]" : "min-h-[84px]", rand)}>{cijfer}</div>;
          }
          return (
            <div key={d} className={cn("relative", inWeek ? "min-h-[150px]" : "min-h-[84px]")}>
              <button
                type="button"
                data-dag={d}
                aria-label={`${dagTekst(d)}, ${van.length === 1 ? "1 les" : `${van.length} lessen`}`}
                aria-pressed={isGekozen}
                onClick={() => kiesDag(d)}
                onKeyDown={(e) => opToets(e, d)}
                className={cn("absolute inset-0 flex cursor-pointer items-start rounded-lg border-2 bg-creme p-1 hover:border-oudroze focus-visible:[outline-offset:-3px]", rand)}
                style={{ font: "inherit" }}
              >
                {cijfer}
              </button>
              <div className="pointer-events-none relative z-10 flex flex-col gap-1 px-1 pb-1 pt-8">
                {van.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-les={item.id}
                    aria-label={`${item.naam}, ${dagTekst(d)} om ${tijd(item.begint_op)}, ${item.soort === "cursus" ? `cursus, les ${item.nummer} van ${item.cursus.lessen.length}, ` : ""}${plekken(item.vrij).toLowerCase()}`}
                    onClick={() => kiesLes(item)}
                    className={cn(
                      "pointer-events-auto flex min-h-[44px] w-full cursor-pointer flex-col justify-center rounded-md px-1.5 py-1 text-left text-[0.8125rem] leading-tight hover:opacity-85",
                      STIJL[item.soort].blok,
                      item.vrij === 0 && "opacity-60",
                    )}
                    style={{ fontFamily: "inherit" }}
                  >
                    <span className="font-bold">{tijd(item.begint_op)}{item.vrij === 0 && " · vol"}</span>
                    <span className="[overflow-wrap:anywhere]">{item.naam}</span>
                    {inWeek && item.vrij > 0 && <span className="pt-1">{plekken(item.vrij)}</span>}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Legenda items={items} />

      <section aria-labelledby="agenda-dagkop" className="flex flex-col gap-2">
        {dag && inBeeld.includes(gekozenDag) ? (
          <>
            <h3 id="agenda-dagkop" className="m-0 text-[1.1875rem] font-bold first-letter:uppercase">{dagTekst(gekozenDag)}</h3>
            <LessenVanDag d={dag} actie={actie} gekozen={gekozenLes} />
          </>
        ) : (
          <h3 id="agenda-dagkop" className="m-0 text-[1.0625rem] font-normal text-gedempt">
            {heeftLessen ? "Kies een les in de kalender." : `Er staan geen lessen in deze ${weergave}.`}
          </h3>
        )}
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Telefoon: dagen onder elkaar, per maand, openklappen per dag
// ---------------------------------------------------------------------------------------------
const Daglijst = ({ dagen, actie, start }: { dagen: Dag[]; actie: Actie; start?: string | null }) => {
  const startdag = dagen.find((d) => d.items.some((i) => i.id === start));
  const [open, setOpen] = useState<Set<string>>(() => new Set([(startdag ?? dagen[0]).sleutel]));
  useEffect(() => {
    if (start && startdag) naarLes(start);
    // Alleen bij het openen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wissel = (s: string) =>
    setOpen((oud) => {
      const nieuw = new Set(oud);
      if (!nieuw.delete(s)) nieuw.add(s);
      return nieuw;
    });

  const maanden: { titel: string; dagen: Dag[] }[] = [];
  for (const d of dagen) {
    const titel = maandTitel(d.sleutel);
    const laatste = maanden[maanden.length - 1];
    if (laatste?.titel === titel) laatste.dagen.push(d);
    else maanden.push({ titel, dagen: [d] });
  }

  return (
    <div className="flex flex-col gap-6">
      {maanden.map((m) => (
        <section key={m.titel} aria-label={m.titel} className="flex flex-col gap-2">
          <h3 className="m-0 font-kop text-2xl font-medium text-magenta first-letter:uppercase">{m.titel}</h3>
          <ol aria-label={`Dagen in ${m.titel}`} className="m-0 flex list-none flex-col gap-2 p-0">
            {m.dagen.map((d) => {
              const isOpen = open.has(d.sleutel);
              return (
                <li key={d.sleutel} className="flex flex-col gap-2">
                  <DagKnop d={d} open={isOpen} onKies={() => wissel(d.sleutel)} />
                  {isOpen && (
                    <div id={`dag-${d.sleutel}`} className="pb-2">
                      <LessenVanDag d={d} actie={actie} gekozen={start} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
};

/** Datumtegel, de lessen van die dag in het kort, en per soort een stip. */
const DagKnop = ({ d, open, onKies }: { d: Dag; open: boolean; onKies: () => void }) => {
  const [weekdag, nummer] = dagTekst(d.sleutel).split(" ");
  const n = d.items.length;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={`dag-${d.sleutel}`}
      onClick={onKies}
      className={cn(
        "flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] p-2 pr-3 text-left transition-colors",
        open ? "border-aubergine bg-aubergine text-white" : "border-roze bg-creme text-aubergine hover:border-aubergine",
      )}
      style={{ font: "inherit" }}
    >
      <span aria-hidden="true" className={cn("flex w-12 shrink-0 flex-col items-center rounded-xl py-1 leading-tight", open ? "bg-white/15" : "bg-white")}>
        <span className="text-[0.75rem] font-semibold uppercase tracking-[0.06em]">{weekdag.slice(0, 2)}</span>
        <span className="text-[1.25rem] font-bold">{nummer}</span>
      </span>
      <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold leading-snug">
        <span className="sr-only">{dagTekst(d.sleutel)}: </span>
        {samenvatting(d.items)}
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
      <span aria-hidden="true" className={cn("shrink-0 text-[1.1rem] transition-transform", open && "rotate-180")}>▾</span>
    </button>
  );
};

export default Agenda;

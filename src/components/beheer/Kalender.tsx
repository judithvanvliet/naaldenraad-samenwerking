import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { dag, tijd } from "@/lib/boeken";
import { cn } from "@/lib/utils";

// Maandkalender in /beheer: per dag de lessen als gekleurd blokje. Op een telefoon stippen per dag,
// met de lessen van de gekozen dag eronder. De lessen komen rechtstreeks uit lesmomenten (RLS: alleen beheerders);
// de bezetting komt uit het rooster dat Rooster.tsx al heeft en ontbreekt dus buiten dat venster.

export type KalenderLes = { id: string; naam: string; begint_op: string };
type Bezetting = { id: string; bezet: number; plekken: number };
type Soort = "volwassenen" | "kinderen" | "cursus" | "afgezegd";
type Les = KalenderLes & { soort: Soort; dag: string };

type Props = {
  /** De momenten uit beheer_rooster, voor de bezetting. Null zolang die laden. */
  momenten: Bezetting[] | null;
  /** Verandert als het rooster opnieuw is geladen; de kalender haalt dan ook opnieuw op. */
  versie: number;
  /** Een lege dag (vandaag of later) is gekozen, of de knop "les toevoegen" bij een dag. Datum als jjjj-mm-dd. */
  onKiesDag: (datum: string) => void;
  /** Een les is aangetikt. Geeft false terug als de les niet in de lijst eronder staat. */
  onKiesLes: (les: KalenderLes) => boolean;
};

const TZ = "Europe/Amsterdam";
const sleutelFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const maandFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", month: "long", year: "numeric" });
/** De kalenderdag in Nederland als jjjj-mm-dd. */
const sleutel = (d: Date) => sleutelFmt.format(d);
/** Een dag als tekst ("woensdag 13 januari"); twaalf uur 's middags valt in Nederland altijd op dezelfde dag. */
const dagTekst = (dagSleutel: string) => dag(`${dagSleutel}T12:00:00Z`);
const twee = (n: number) => String(n).padStart(2, "0");
const DAG_MS = 86_400_000;
const WEEKDAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];

const STIJL: Record<Soort, { naam: string; blok: string; stip: string }> = {
  volwassenen: { naam: "Volwassenen", blok: "border border-aubergine bg-aubergine text-white", stip: "bg-aubergine" },
  kinderen: { naam: "Kinderen", blok: "border border-magenta bg-magenta text-white", stip: "bg-magenta" },
  cursus: { naam: "Cursus", blok: "border border-aubergine bg-roze text-aubergine", stip: "border border-aubergine bg-roze" },
  afgezegd: { naam: "Afgezegd", blok: "border border-dashed border-gedempt bg-white text-gedempt line-through", stip: "border border-dashed border-gedempt bg-white" },
};

const knopRond =
  "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 text-[0.9375rem] font-semibold text-aubergine hover:bg-aubergine hover:text-white";

const Kalender = ({ momenten, versie, onKiesDag, onKiesLes }: Props) => {
  const vandaag = sleutel(new Date());
  const [maand, setMaand] = useState(() => ({ jaar: Number(vandaag.slice(0, 4)), maand: Number(vandaag.slice(5, 7)) - 1 }));
  const [lessen, setLessen] = useState<Les[] | null>(null);
  const [fout, setFout] = useState(false);
  const [gekozen, setGekozen] = useState(vandaag);
  const [melding, setMelding] = useState("");
  const raster = useRef<HTMLDivElement>(null);

  const maandSleutel = `${maand.jaar}-${twee(maand.maand + 1)}`;

  useEffect(() => {
    let actief = true;
    // Een dag ruimer ophalen dan de maand en daarna op Nederlandse dag filteren, zodat de randen van de maand kloppen.
    const van = new Date(Date.UTC(maand.jaar, maand.maand, 1) - DAG_MS).toISOString();
    const tot = new Date(Date.UTC(maand.jaar, maand.maand + 1, 1) + DAG_MS).toISOString();
    supabase
      .from("lesmomenten")
      .select("id, begint_op, status, cursus_id, lessoorten(naam, doelgroep)")
      .gte("begint_op", van)
      .lt("begint_op", tot)
      .order("begint_op")
      .then(({ data, error }) => {
        if (!actief) return;
        if (error) {
          setFout(true);
          setLessen([]);
          return;
        }
        type Rij = { id: string; begint_op: string; status: string; cursus_id: string | null; lessoorten: { naam: string; doelgroep: string } | { naam: string; doelgroep: string }[] | null };
        const rijen = (data ?? []) as unknown as Rij[];
        setFout(false);
        setLessen(
          rijen
            .map((r) => {
              const s = Array.isArray(r.lessoorten) ? r.lessoorten[0] : r.lessoorten;
              const soort: Soort = r.status === "afgezegd" ? "afgezegd" : r.cursus_id ? "cursus" : s?.doelgroep === "kinderen" ? "kinderen" : "volwassenen";
              return { id: r.id, naam: s?.naam ?? "Les", begint_op: r.begint_op, soort, dag: sleutel(new Date(r.begint_op)) };
            })
            .filter((l) => l.dag.startsWith(maandSleutel)),
        );
      });
    return () => {
      actief = false;
    };
  }, [maand, maandSleutel, versie]);

  const perDag = useMemo(() => {
    const m = new Map<string, Les[]>();
    for (const l of lessen ?? []) m.set(l.dag, [...(m.get(l.dag) ?? []), l]);
    return m;
  }, [lessen]);
  const bezetting = useMemo(() => new Map((momenten ?? []).map((m) => [m.id, m])), [momenten]);

  const aantalDagen = new Date(Date.UTC(maand.jaar, maand.maand + 1, 0)).getUTCDate();
  const leegVooraf = (new Date(Date.UTC(maand.jaar, maand.maand, 1)).getUTCDay() + 6) % 7;
  const dagen = Array.from({ length: aantalDagen }, (_, i) => `${maandSleutel}-${twee(i + 1)}`);
  const titel = maandFmt.format(new Date(Date.UTC(maand.jaar, maand.maand, 1)));
  const geladen = lessen !== null;

  const blader = (stap: number) => {
    const d = new Date(Date.UTC(maand.jaar, maand.maand + stap, 1));
    setLessen(null);
    setMelding("");
    setMaand({ jaar: d.getUTCFullYear(), maand: d.getUTCMonth() });
  };
  const naarVandaag = () => {
    const doel = { jaar: Number(vandaag.slice(0, 4)), maand: Number(vandaag.slice(5, 7)) - 1 };
    if (doel.jaar !== maand.jaar || doel.maand !== maand.maand) {
      setLessen(null);
      setMaand(doel);
    }
    setMelding("");
    setGekozen(vandaag);
  };

  const kiesDag = (d: string) => {
    setGekozen(d);
    setMelding("");
    // Een lege dag die nog komt: meteen door naar het formulier.
    if (geladen && !fout && !perDag.has(d) && d >= vandaag) onKiesDag(d);
  };
  const kiesLes = (l: Les) => {
    setGekozen(l.dag);
    setMelding(
      onKiesLes(l)
        ? ""
        : `De les van ${dag(l.begint_op)} om ${tijd(l.begint_op)} staat niet in de lijst hieronder. Die lijst loopt van eergisteren tot tien weken vooruit.`,
    );
  };

  // Pijltjestoetsen verplaatsen de focus binnen de maand, net als in een gewone agenda.
  const opToets = (e: KeyboardEvent<HTMLButtonElement>, d: string) => {
    const stap = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!stap) return;
    const doel = new Date(Date.parse(`${d}T12:00:00Z`) + stap * DAG_MS).toISOString().slice(0, 10);
    const knop = raster.current?.querySelector<HTMLButtonElement>(`[data-dag="${doel}"]`);
    if (!knop) return;
    e.preventDefault();
    knop.focus();
  };

  const bezet = (l: Les) => (l.soort === "afgezegd" ? undefined : bezetting.get(l.id));
  const lesLabel = (l: Les) => {
    const b = bezet(l);
    return [
      l.naam,
      `${dag(l.begint_op)} om ${tijd(l.begint_op)}`,
      l.soort === "afgezegd" ? "afgezegd" : STIJL[l.soort].naam.toLowerCase(),
      b ? `${b.bezet} van ${b.plekken} plekken bezet` : "",
    ].filter(Boolean).join(", ");
  };
  const dagLabel = (d: string) => {
    const n = perDag.get(d)?.length ?? 0;
    const aantal = !geladen ? "" : n === 0 ? ", geen lessen" : n === 1 ? ", 1 les" : `, ${n} lessen`;
    return `${dagTekst(d)}${aantal}${d === vandaag ? ", vandaag" : ""}`;
  };

  const gekozenInBeeld = gekozen.startsWith(maandSleutel);
  const lessenGekozen = perDag.get(gekozen) ?? [];

  return (
    <section aria-labelledby="kalender-kop" data-testid="kalender" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id="kalender-kop" className="m-0 text-[1.1875rem] font-bold">Kalender</h3>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => blader(-1)} aria-label="Vorige maand" className={knopRond}>
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" onClick={naarVandaag} className={knopRond}>Vandaag</button>
          <button type="button" onClick={() => blader(1)} aria-label="Volgende maand" className={knopRond}>
            <span aria-hidden="true">›</span>
          </button>
        </div>
      </div>
      <p aria-live="polite" data-testid="kalender-maand" className="m-0 font-kop text-2xl font-medium text-magenta first-letter:uppercase">{titel}</p>

      {fout && <p role="alert" className="m-0 font-semibold text-fout">De kalender laadt niet. Probeer het later opnieuw.</p>}

      {/* Op een telefoon loopt het raster iets door in de rand van de kaart, zodat elke dag minstens 44 px breed is. */}
      <div ref={raster} className="-mx-4 grid grid-cols-7 gap-px sm:mx-0 sm:gap-1">
        {WEEKDAGEN.map((w) => (
          <div key={w} aria-hidden="true" className="pb-1 text-center text-[0.8125rem] font-bold uppercase tracking-wide text-gedempt">{w}</div>
        ))}
        {Array.from({ length: leegVooraf }, (_, i) => <div key={`leeg-${i}`} aria-hidden="true" />)}
        {dagen.map((d) => {
          const vanDag = perDag.get(d) ?? [];
          const isVandaag = d === vandaag;
          const isGekozen = d === gekozen;
          return (
            <div key={d} className="relative min-h-[52px] sm:min-h-[104px]">
              <button
                type="button"
                data-dag={d}
                aria-label={dagLabel(d)}
                aria-pressed={isGekozen}
                onClick={() => kiesDag(d)}
                onKeyDown={(e) => opToets(e, d)}
                className={cn(
                  "absolute inset-0 flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 p-1 text-aubergine hover:border-oudroze focus-visible:[outline-offset:-3px] sm:items-start",
                  d < vandaag ? "bg-creme/50" : "bg-creme",
                  isGekozen ? "border-aubergine hover:border-aubergine" : isVandaag ? "border-magenta" : "border-transparent",
                )}
                style={{ font: "inherit" }}
              >
                <span
                  className={cn(
                    "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[0.875rem] font-bold leading-none",
                    isVandaag ? "bg-magenta text-white" : d < vandaag ? "text-gedempt" : "text-aubergine",
                  )}
                >
                  {Number(d.slice(8))}
                </span>
                <span aria-hidden="true" className="flex flex-wrap justify-center gap-[3px] sm:hidden">
                  {vanDag.slice(0, 4).map((l) => <span key={l.id} className={cn("h-2 w-2 rounded-full", STIJL[l.soort].stip)} />)}
                </span>
              </button>
              {vanDag.length > 0 && (
                <div className="pointer-events-none relative z-10 hidden flex-col gap-1 px-1 pb-1 pt-8 sm:flex">
                  {vanDag.map((l) => {
                    const b = bezet(l);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        data-les={l.id}
                        aria-label={lesLabel(l)}
                        title={l.naam}
                        onClick={() => kiesLes(l)}
                        className={cn(
                          "pointer-events-auto flex min-h-[44px] w-full cursor-pointer flex-col justify-center rounded-md px-1.5 py-1 text-left text-[0.8125rem] leading-tight hover:opacity-85",
                          STIJL[l.soort].blok,
                        )}
                        style={{ fontFamily: "inherit" }}
                      >
                        <span className="flex justify-between gap-1 font-bold">
                          <span>{tijd(l.begint_op)}</span>
                          {b && <span className="font-semibold">{b.bezet}/{b.plekken}</span>}
                        </span>
                        <span className="w-full truncate">{l.naam}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <ul aria-label="Legenda" className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[0.9375rem]">
        {(Object.keys(STIJL) as Soort[]).map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("h-3.5 w-3.5 rounded-full", STIJL[s].stip)} />
            <span className={s === "afgezegd" ? "text-gedempt line-through" : undefined}>{STIJL[s].naam}</span>
          </li>
        ))}
      </ul>

      <div data-testid="kalender-dag" className="flex flex-col gap-2 rounded-2xl border border-roze p-4">
        {!gekozenInBeeld && <p className="m-0 text-gedempt">Tik op een dag. Je ziet dan de lessen, of je voegt er een les toe.</p>}
        {gekozenInBeeld && (
          <>
            <h4 aria-live="polite" className="m-0 text-[1.0625rem] font-bold first-letter:uppercase">{dagTekst(gekozen)}</h4>
            {!geladen && <p className="m-0 text-gedempt">Laden…</p>}
            {geladen && lessenGekozen.length === 0 && <p className="m-0 text-gedempt">Geen lessen op deze dag.</p>}
            {lessenGekozen.length > 0 && (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {lessenGekozen.map((l) => {
                  const b = bezet(l);
                  return (
                    <li key={l.id}>
                      <button
                        type="button"
                        aria-label={lesLabel(l)}
                        onClick={() => kiesLes(l)}
                        className={cn(
                          "flex min-h-[48px] w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-0 rounded-xl px-3 py-2 text-left hover:opacity-85",
                          STIJL[l.soort].blok,
                        )}
                        style={{ font: "inherit" }}
                      >
                        <span>
                          <span className="font-bold">{tijd(l.begint_op)}</span> {l.naam}
                        </span>
                        <span className="text-[0.9375rem] font-semibold">
                          {l.soort === "afgezegd" ? "Afgezegd" : b ? `${b.bezet}/${b.plekken}` : STIJL[l.soort].naam}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {geladen && gekozen >= vandaag && lessenGekozen.length > 0 && (
              <button type="button" onClick={() => onKiesDag(gekozen)} className={`${knopRond} self-start`}>
                Les toevoegen op deze dag
              </button>
            )}
            {geladen && gekozen < vandaag && lessenGekozen.length === 0 && (
              <p className="m-0 text-gedempt">Deze dag is voorbij. Je kunt er geen les meer toevoegen.</p>
            )}
          </>
        )}
        <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      </div>
    </section>
  );
};

export default Kalender;

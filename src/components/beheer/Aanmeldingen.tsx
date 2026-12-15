import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { downloadTekst, naarCsv } from "@/lib/csv";

export type Aanmelding = {
  id: string;
  voornaam: string;
  email: string;
  interesses: string[];
  aangemeld_op: string;
};

type Filter = { soort: "alles" } | { soort: "geen" } | { soort: "les"; titel: string };
type Volgorde = "nieuw" | "oud" | "naam";

const PER_KEER = 25;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const datum = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", year: "numeric" });

function past(r: Aanmelding, f: Filter): boolean {
  if (f.soort === "les") return r.interesses.includes(f.titel);
  return f.soort === "alles" || r.interesses.length === 0;
}

export const Keuze = ({ naam, aantal, aan, onKies }: { naam: string; aantal: number; aan: boolean; onKies: () => void }) => (
  <button
    type="button"
    aria-pressed={aan}
    onClick={onKies}
    className={cn(
      "inline-flex min-h-[44px] max-w-full cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-4 text-left font-semibold",
      aan ? "border-magenta bg-magenta text-white" : "border-oudroze bg-white text-aubergine hover:bg-creme",
    )}
  >
    <span className="min-w-0 break-words">{naam}</span>
    <span className={cn("rounded-full px-2 text-sm font-bold", aan ? "bg-white text-magenta" : "bg-roze text-aubergine")}>{aantal}</span>
  </button>
);

/** Overzicht van de aanmeldingen: aantal per les, filteren, zoeken en sorteren. */
const Aanmeldingen = ({ rijen, onVerwijder }: { rijen: Aanmelding[]; onVerwijder: (r: Aanmelding) => void }) => {
  const [gekozen, setGekozen] = useState<Filter>({ soort: "alles" });
  const [zoek, setZoek] = useState("");
  const [volgorde, setVolgorde] = useState<Volgorde>("nieuw");
  const [aantalTonen, setAantalTonen] = useState(PER_KEER);

  const tellingen = useMemo(() => {
    const t = new Map<string, number>();
    rijen.forEach((r) => new Set(r.interesses).forEach((i) => t.set(i, (t.get(i) ?? 0) + 1)));
    return [...t].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "nl"));
  }, [rijen]);
  const zonderKeuze = rijen.filter((r) => r.interesses.length === 0).length;
  const nieuw = rijen.filter((r) => Date.now() - Date.parse(r.aangemeld_op) < WEEK).length;

  // Is de laatste aanmelding van een filter verwijderd, dan bestaat de knop niet meer: val terug op alles.
  const filter: Filter = rijen.some((r) => past(r, gekozen)) ? gekozen : { soort: "alles" };

  const q = zoek.trim().toLocaleLowerCase("nl");
  const gefilterd = rijen
    .filter((r) => past(r, filter) && (!q || `${r.voornaam} ${r.email}`.toLocaleLowerCase("nl").includes(q)))
    .sort((a, b) => {
      if (volgorde === "naam") return a.voornaam.localeCompare(b.voornaam, "nl");
      const d = Date.parse(b.aangemeld_op) - Date.parse(a.aangemeld_op);
      return volgorde === "nieuw" ? d : -d;
    });

  const kies = (f: Filter) => {
    setGekozen(f);
    setAantalTonen(PER_KEER);
  };

  const exporteer = () => {
    const csv = naarCsv(
      ["Voornaam", "E-mail", "Interesses", "Aangemeld op"],
      gefilterd.map((r) => [r.voornaam, r.email, r.interesses.join(", "), new Date(r.aangemeld_op).toISOString().slice(0, 10)]),
    );
    const deel = gefilterd.length === rijen.length ? "" : "-selectie";
    downloadTekst(`aanmeldingen-naaldenraad${deel}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  if (rijen.length === 0) return <p className="m-0 text-gedempt">Er zijn nog geen aanmeldingen.</p>;

  return (
    <>
      <div>
        <p className="m-0 text-xl font-semibold">
          {rijen.length} {rijen.length === 1 ? "aanmelding" : "aanmeldingen"}
          {nieuw > 0 && <span className="text-base font-normal text-gedempt"> · {nieuw} in de afgelopen 7 dagen</span>}
        </p>
        <p className="m-0 mt-1 text-sm text-gedempt">
          Iedereen in deze lijst heeft zich aangemeld voor de nieuwsbrief. Bij elke naam staan de lessen waar diegene interesse in heeft.
        </p>
      </div>

      <div role="group" aria-label="Filter op les" className="flex flex-wrap gap-2">
        <Keuze naam="Alle aanmeldingen" aantal={rijen.length} aan={filter.soort === "alles"} onKies={() => kies({ soort: "alles" })} />
        {tellingen.map(([titel, n]) => (
          <Keuze
            key={titel}
            naam={titel}
            aantal={n}
            aan={filter.soort === "les" && filter.titel === titel}
            onKies={() => kies({ soort: "les", titel })}
          />
        ))}
        {zonderKeuze > 0 && (
          <Keuze naam="Geen les gekozen" aantal={zonderKeuze} aan={filter.soort === "geen"} onKies={() => kies({ soort: "geen" })} />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="aanmeldingen-zoek" className="text-sm font-bold">Zoek op naam of e-mailadres</label>
          <input
            id="aanmeldingen-zoek"
            type="search"
            autoComplete="off"
            value={zoek}
            onChange={(e) => {
              setZoek(e.target.value);
              setAantalTonen(PER_KEER);
            }}
            className="invoer w-full min-w-0"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="aanmeldingen-volgorde" className="text-sm font-bold">Volgorde</label>
          <select
            id="aanmeldingen-volgorde"
            value={volgorde}
            onChange={(e) => {
              setVolgorde(e.target.value as Volgorde);
              setAantalTonen(PER_KEER);
            }}
            className="invoer w-full"
          >
            <option value="nieuw">Nieuwste eerst</option>
            <option value="oud">Oudste eerst</option>
            <option value="naam">Naam A tot Z</option>
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="m-0 text-gedempt">
          {gefilterd.length === 0
            ? "Geen aanmeldingen gevonden."
            : `${Math.min(aantalTonen, gefilterd.length)} van ${gefilterd.length} getoond`}
        </p>
        <button type="button" onClick={exporteer} disabled={gefilterd.length === 0} className="knop-primair cursor-pointer border-0 disabled:opacity-60">
          {gefilterd.length === rijen.length ? "Download CSV" : `Download selectie (${gefilterd.length})`}
        </button>
      </div>

      {gefilterd.length > 0 && (
        <ul className="m-0 list-none border-0 border-t border-solid border-roze p-0">
          {gefilterd.slice(0, aantalTonen).map((r) => (
            <li
              key={r.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-0 border-b border-solid border-roze py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
            >
              <div className="min-w-0">
                <p className="m-0 break-words font-bold leading-snug">{r.voornaam}</p>
                <p className="m-0 break-all text-sm leading-snug">{r.email}</p>
              </div>
              <div className="order-last col-span-2 flex min-w-0 flex-wrap gap-1 sm:order-none sm:col-span-1">
                {r.interesses.length ? (
                  r.interesses.map((i) => (
                    <span
                      key={i}
                      className={cn(
                        "break-words rounded-full px-2 py-[0.1rem] text-[0.8125rem] font-semibold",
                        filter.soort === "les" && filter.titel === i ? "bg-magenta text-white" : "bg-roze text-aubergine",
                      )}
                    >
                      {i}
                    </span>
                  ))
                ) : (
                  <span className="text-sm text-gedempt">Geen les gekozen</span>
                )}
              </div>
              <p className="order-last col-span-2 m-0 whitespace-nowrap text-sm text-gedempt sm:order-none sm:col-span-1">
                {datum.format(new Date(r.aangemeld_op))}
              </p>
              <button
                type="button"
                onClick={() => onVerwijder(r)}
                aria-label={`Verwijderen: aanmelding van ${r.voornaam} (${r.email})`}
                className="inline-flex min-h-[44px] cursor-pointer items-center border-0 bg-transparent px-1 text-sm font-semibold text-fout underline"
              >
                Verwijderen
              </button>
            </li>
          ))}
        </ul>
      )}

      {gefilterd.length > aantalTonen && (
        <button
          type="button"
          onClick={() => setAantalTonen((n) => n + PER_KEER)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center self-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white"
        >
          Toon er {Math.min(PER_KEER, gefilterd.length - aantalTonen)} meer
        </button>
      )}
      <p className="m-0 text-sm text-gedempt">Tip: download maandelijks de CSV van alle aanmeldingen als back-up.</p>
    </>
  );
};

export default Aanmeldingen;

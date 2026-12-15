import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { dag, datumDelen, maandJaar, tijd } from "@/lib/boeken";
import { cn } from "@/lib/utils";
import LesMail, { type LesMailVraag } from "@/components/beheer/LesMail";
import Kalender, { type KalenderLes } from "@/components/beheer/Kalender";

// Keuze Judith (blad Vragen, v-starttijd): een les begint op een heel uur, een half uur of een kwartier.
const KWARTIER_FOUT = "Een les begint op een heel uur, een half uur of een kwartier, bijvoorbeeld 10:00, 10:15, 10:30 of 10:45.";
const opKwartier = (tijd: string) => /^\d{2}:(00|15|30|45)(:00)?$/.test(tijd);

// Rooster en deelnemerslijst in /beheer (demo boeken en betalen).
// Lezen en de twee handelingen (niet gekomen, les verplaatsen) lopen via functies in de database;
// een lesmoment toevoegen is een gewone insert die RLS alleen aan beheerders toestaat.

type Deelnemer = {
  boeking_id: string;
  /** Bij een gratis kinderles de voornaam van het kind. */
  voornaam: string;
  email: string;
  status: string;
  betaalwijze: "strip" | "los" | "cursus" | "gratis";
  /** Alleen bij gratis kinderlessen: de ouder die het kind aanmeldde. */
  ouder?: string | null;
  telefoon?: string | null;
};
type Moment = { id: string; les: string; begint_op: string; status: "gepland" | "afgezegd"; plekken: number; bezet: number; deelnemers: Deelnemer[] };
type Lessoort = { id: string; naam: string; max_deelnemers: number };

const knopKlein =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 text-[0.9375rem] font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:opacity-60";

const STATUS: Record<string, string> = { geboekt: "", te_laat_afgezegd: "te laat afgezegd", niet_gekomen: "niet gekomen" };

/** Het rooster per maand en per dag, zodat de lijst met een oogopslag te lezen is. Het rooster komt al op tijd gesorteerd binnen. */
const perMaand = (momenten: Moment[]) => {
  const maanden: { naam: string; dagen: { naam: string; momenten: Moment[] }[] }[] = [];
  for (const m of momenten) {
    const mnd = maandJaar(m.begint_op);
    const d = dag(m.begint_op);
    let maand = maanden[maanden.length - 1];
    if (!maand || maand.naam !== mnd) maanden.push((maand = { naam: mnd, dagen: [] }));
    const laatste = maand.dagen[maand.dagen.length - 1];
    if (laatste && laatste.naam === d) laatste.momenten.push(m);
    else maand.dagen.push({ naam: d, momenten: [m] });
  }
  return maanden;
};

const Rooster = () => {
  const [momenten, setMomenten] = useState<Moment[] | null>(null);
  const [soorten, setSoorten] = useState<Lessoort[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  /** Net een les met deelnemers verplaatst: vraag of ze een mail krijgen. */
  const [lesMail, setLesMail] = useState<LesMailVraag | null>(null);
  const [nieuw, setNieuw] = useState({ soort: "", datum: "", tijd: "19:30", plekken: "" });

  // Telt op bij elke keer laden, zodat de kalender dan ook ververst.
  const [versie, setVersie] = useState(0);
  const formulier = useRef<HTMLFormElement>(null);
  const soortVeld = useRef<HTMLSelectElement>(null);

  const laad = useCallback(async () => {
    const [r, s] = await Promise.all([
      supabase.rpc("beheer_rooster"),
      supabase.from("lessoorten").select("id, naam, max_deelnemers").order("naam"),
    ]);
    if (r.error || s.error) return setFout("Het rooster laadt niet. Probeer het later opnieuw.");
    setMomenten((r.data ?? []) as Moment[]);
    setSoorten((s.data ?? []) as Lessoort[]);
    setVersie((v) => v + 1);
  }, []);

  useEffect(() => {
    laad();
  }, [laad]);

  const doe = async (actie: () => PromiseLike<{ error: { message: string; details?: string } | null }>, gelukt: string) => {
    setBezig(true);
    setFout("");
    setMelding("");
    setLesMail(null);
    const { error } = await actie();
    if (error) setFout(error.details ? error.message : "Dat lukte niet. Probeer het later opnieuw.");
    else setMelding(gelukt);
    await laad();
    setBezig(false);
    return !error;
  };

  const nietGekomen = (d: Deelnemer) =>
    doe(() => supabase.rpc("beheer_niet_gekomen", { p_boeking: d.boeking_id }), `${d.voornaam} staat op niet gekomen.`);

  // Punt 10 (overleg 1 december): Judith zegt een les niet af maar plant hem opnieuw in, bij twee of minder aanmeldingen.
  // De deelnemers verhuizen mee. Er wordt niets terugbetaald.
  const [verplaats, setVerplaats] = useState({ datum: "", tijd: "" });
  const lesVerplaatsen = async (m: Moment) => {
    if (!verplaats.datum || !verplaats.tijd) return setFout("Kies een nieuwe datum en tijd.");
    if (!opKwartier(verplaats.tijd)) return setFout(KWARTIER_FOUT);
    const begint = new Date(`${verplaats.datum}T${verplaats.tijd}`);
    if (Number.isNaN(begint.getTime())) return setFout("Deze datum of tijd klopt niet.");
    const geboekt = m.deelnemers.filter((d) => d.status === "geboekt");
    const n = geboekt.length;
    if (!window.confirm(`${m.les} verplaatsen naar ${dag(begint.toISOString())} om ${tijd(begint.toISOString())}? ${n === 0 ? "Er zijn geen boekingen." : `${n} ${n === 1 ? "deelnemer verhuist" : "deelnemers verhuizen"} mee. Daarna kun je ze mailen.`}`)) return;
    setVerplaats({ datum: "", tijd: "" });
    const nieuweTijd = `${dag(begint.toISOString())} om ${tijd(begint.toISOString())}`;
    const gelukt = await doe(
      () => supabase.rpc("beheer_les_verplaatsen", { p_lesmoment: m.id, p_nieuw_begint_op: begint.toISOString() }),
      `${m.les} is verplaatst naar ${nieuweTijd}.`,
    );
    if (gelukt && n > 0) {
      setLesMail({
        id: m.id,
        les: m.les,
        oud: `${dag(m.begint_op)} om ${tijd(m.begint_op)}`,
        nieuw: nieuweTijd,
        adressen: [...new Set(geboekt.map((d) => d.email))],
      });
    }
  };

  const voegToe = (e: FormEvent) => {
    e.preventDefault();
    const soort = soorten.find((s) => s.id === nieuw.soort);
    if (!soort || !nieuw.datum || !nieuw.tijd) return setFout("Kies een les, een datum en een tijd.");
    if (!opKwartier(nieuw.tijd)) return setFout(KWARTIER_FOUT);
    // De browser rekent datum en tijd om vanuit de tijdzone van dit apparaat (in Nederland: Nederlandse tijd).
    const begint = new Date(`${nieuw.datum}T${nieuw.tijd}`);
    if (Number.isNaN(begint.getTime())) return setFout("Deze datum of tijd klopt niet.");
    const plekken = Number(nieuw.plekken) || soort.max_deelnemers;
    return doe(
      () => supabase.from("lesmomenten").insert({ lessoort_id: soort.id, begint_op: begint.toISOString(), max_deelnemers: plekken }),
      `${soort.naam} op ${dag(begint.toISOString())} om ${tijd(begint.toISOString())} staat in de agenda.`,
    );
  };

  // Vanuit de kalender: scrollen zonder animatie als iemand dat zo heeft ingesteld.
  const inBeeld = (el: HTMLElement | null, focus: HTMLElement | null) => {
    if (!el) return;
    const rustig = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    focus?.focus({ preventScroll: true });
    el.scrollIntoView({ behavior: rustig ? "auto" : "smooth", block: "center" });
  };

  /** Een lege dag in de kalender: de datum staat klaar in het formulier "Les toevoegen". */
  const dagGekozen = (datum: string) => {
    setFout("");
    setNieuw((n) => ({ ...n, datum }));
    inBeeld(formulier.current, soortVeld.current);
  };

  /** Een les in de kalender: die klapt open in de lijst. Buiten het venster van het rooster staat hij daar niet. */
  const lesGekozen = (les: KalenderLes) => {
    if (!(momenten ?? []).some((m) => m.id === les.id)) return false;
    setOpen(les.id);
    const rij = document.getElementById(`les-${les.id}`);
    inBeeld(rij, rij?.querySelector("button") ?? null);
    return true;
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="m-0 text-gedempt">Tik op een lege dag om een les toe te voegen, of op een les voor de deelnemerslijst.</p>

      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {lesMail && (
        <LesMail
          key={`${lesMail.id}-${lesMail.nieuw}`}
          vraag={lesMail}
          onKlaar={(tekst) => {
            setLesMail(null);
            setMelding(tekst);
          }}
        />
      )}
      {momenten === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}

      <Kalender momenten={momenten} versie={versie} onKiesDag={dagGekozen} onKiesLes={lesGekozen} />

      <h3 className="m-0 text-[1.1875rem] font-bold">Lijst met deelnemers</h3>
      <div className="flex flex-col gap-5">
        {perMaand(momenten ?? []).map((maand) => (
          <section key={maand.naam} aria-label={maand.naam} className="flex flex-col gap-3">
            <h4 className="m-0 border-b border-roze pb-1 text-[0.9375rem] font-bold uppercase tracking-[0.06em] text-gedempt">{maand.naam}</h4>
            <ol className="m-0 flex list-none flex-col gap-3 p-0">
              {maand.dagen.map((d) => {
                const { weekdag, nummer } = datumDelen(d.momenten[0].begint_op);
                return (
                  <li key={d.naam} className="grid grid-cols-[3rem_1fr] items-start gap-3">
                    <span aria-hidden="true" className="flex flex-col items-center rounded-xl bg-aubergine py-1 leading-tight text-white">
                      <span className="text-[0.75rem] font-semibold uppercase tracking-[0.06em]">{weekdag}</span>
                      <span className="text-[1.25rem] font-bold">{nummer}</span>
                    </span>
                    <ul aria-label={d.naam} className="m-0 flex list-none flex-col gap-2 p-0">
                      {d.momenten.map((m) => {
                        const isOpen = open === m.id;
                        const vol = m.bezet >= m.plekken;
                        return (
                          <li key={m.id} id={`les-${m.id}`} className={cn("rounded-2xl border border-roze bg-creme", m.status === "afgezegd" && "opacity-70", isOpen && "border-aubergine")}>
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() => setOpen(isOpen ? null : m.id)}
                              className="grid min-h-[48px] w-full cursor-pointer items-center gap-x-3 gap-y-1 border-0 bg-transparent px-3 py-2 text-left text-aubergine [grid-template-areas:'tijd_telling'_'naam_naam'] [grid-template-columns:1fr_auto] sm:[grid-template-areas:'tijd_naam_telling'] sm:[grid-template-columns:3.25rem_1fr_auto]"
                              style={{ font: "inherit" }}
                            >
                              <span className="font-bold tabular-nums [grid-area:tijd]">{tijd(m.begint_op)}</span>
                              <span className="min-w-0 font-semibold [grid-area:naam]">
                                {m.les}
                                <span className="sr-only">, {dag(m.begint_op)}</span>
                              </span>
                              <span className="flex items-center gap-2 [grid-area:telling]">
                                {m.status !== "afgezegd" && (
                                  <span aria-hidden="true" className="hidden h-2 w-16 overflow-hidden rounded-full bg-roze sm:block">
                                    <span className={cn("block h-full rounded-full", vol ? "bg-magenta" : "bg-aubergine")} style={{ width: `${Math.min(100, (m.bezet / Math.max(1, m.plekken)) * 100)}%` }} />
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "whitespace-nowrap rounded-full px-2 py-[0.1rem] text-[0.9375rem] font-semibold tabular-nums",
                                    m.status === "afgezegd" ? "text-fout" : m.bezet > 0 ? "bg-aubergine text-white" : "text-gedempt",
                                    vol && m.status !== "afgezegd" && "bg-magenta",
                                  )}
                                >
                                  {m.status === "afgezegd" ? "Afgezegd" : `${m.bezet} van ${m.plekken}`}
                                </span>
                                <span aria-hidden="true" className={cn("text-gedempt transition-transform", isOpen && "rotate-180")}>▾</span>
                              </span>
                            </button>
                            {isOpen && (
                              <div className="flex flex-col gap-3 border-t border-roze p-4">
                                {m.deelnemers.length === 0 && <p className="m-0 text-gedempt">Nog geen boekingen.</p>}
                                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                                  {m.deelnemers.map((d) => (
                                    <li key={d.boeking_id} className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="flex flex-col">
                                        <span className="font-semibold">
                                          {d.voornaam}
                                          {STATUS[d.status] && <span className="font-normal text-fout"> · {STATUS[d.status]}</span>}
                                        </span>
                                        <span className="break-all text-[0.9375rem] text-gedempt">
                                          {d.betaalwijze === "gratis"
                                            ? [`kind van ${d.ouder ?? "onbekend"}`, d.telefoon ?? "geen telefoon", d.email].filter(Boolean).join(" · ")
                                            : `${d.email} · ${d.betaalwijze === "strip" ? "strip" : d.betaalwijze === "cursus" ? "cursus" : "losse les"}`}
                                        </span>
                                      </span>
                                      <span className="flex flex-wrap gap-2">
                                        {/* Opent het eigen mailprogramma van de beheerder; er gaat niets via de site. */}
                                        <a
                                          href={`mailto:${d.email}?subject=${encodeURIComponent(`${m.les} bij Naald&Raad`)}`}
                                          aria-label={`Mail ${d.ouder ?? d.voornaam}`}
                                          className={`${knopKlein} no-underline`}
                                        >
                                          Mail
                                        </a>
                                        {d.status === "geboekt" && m.status === "gepland" && (
                                          <button type="button" disabled={bezig} onClick={() => nietGekomen(d)} className={knopKlein}>Niet gekomen</button>
                                        )}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                {m.status === "gepland" && m.bezet <= 2 && (
                                  <div className="flex flex-wrap items-end gap-3 rounded-xl border border-roze p-3">
                                    <div className="flex flex-col gap-1">
                                      <label htmlFor={`vp-datum-${m.id}`} className="font-bold">Nieuwe datum</label>
                                      <input id={`vp-datum-${m.id}`} type="date" value={verplaats.datum} onChange={(e) => setVerplaats({ ...verplaats, datum: e.target.value })} className="invoer" />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                      <label htmlFor={`vp-tijd-${m.id}`} className="font-bold">Nieuwe tijd</label>
                                      <input id={`vp-tijd-${m.id}`} type="time" step={900} value={verplaats.tijd} onChange={(e) => setVerplaats({ ...verplaats, tijd: e.target.value })} className="invoer" />
                                    </div>
                                    <button type="button" disabled={bezig} onClick={() => lesVerplaatsen(m)} className={knopKlein}>
                                      Les verplaatsen
                                    </button>
                                  </div>
                                )}
                                {m.status === "gepland" && m.bezet > 2 && (
                                  <p className="m-0 text-gedempt">Deze les heeft meer dan twee aanmeldingen en gaat door.</p>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      <form ref={formulier} onSubmit={voegToe} noValidate className="flex flex-col gap-3 rounded-2xl border border-roze p-4">
        <h3 className="m-0 text-[1.1875rem] font-bold">Les toevoegen</h3>
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-[12rem] flex-1 flex-col gap-1 font-bold">
            Les
            <select ref={soortVeld} value={nieuw.soort} onChange={(e) => setNieuw({ ...nieuw, soort: e.target.value })} className="invoer font-normal">
              <option value="">Kies een les</option>
              {soorten.map((s) => (
                <option key={s.id} value={s.id}>{s.naam}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Datum
            <input type="date" value={nieuw.datum} onChange={(e) => setNieuw({ ...nieuw, datum: e.target.value })} className="invoer font-normal" />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Tijd
            <input type="time" step={900} value={nieuw.tijd} onChange={(e) => setNieuw({ ...nieuw, tijd: e.target.value })} className="invoer font-normal" />
          </label>
          <label className="flex w-28 flex-col gap-1 font-bold">
            Plekken
            <input
              type="number"
              min={1}
              max={50}
              placeholder={String(soorten.find((s) => s.id === nieuw.soort)?.max_deelnemers ?? "")}
              value={nieuw.plekken}
              onChange={(e) => setNieuw({ ...nieuw, plekken: e.target.value })}
              className="invoer font-normal"
            />
          </label>
        </div>
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer self-start border-0 disabled:opacity-70">Toevoegen</button>
      </form>
    </div>
  );
};

export default Rooster;

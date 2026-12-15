import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { dagKort } from "@/lib/boeken";
import { TEKST_KOLOMMEN, type Cursustekst } from "@/lib/cursusteksten";

// Blok Cursussen (overleg Judith 15-12): wat een cursus kost en hoeveel plekken er zijn, en de beschrijvingen op de
// pagina Cursussen en lessen. Opslaan van de gegevens loopt via een functie in de database, die bewaakt dat er niet
// minder plekken komen dan er deelnemers zijn (migratie 20261215000100).

type Cursus = {
  id: string;
  naam: string;
  toelichting: string;
  prijs_cent: number;
  plekken: number | null;
  bezet: number;
  lessen: string[];
};
type Tekst = Cursustekst & { zichtbaar: boolean };

const centen = (s: string) => Math.round(Number(s.trim().replace(",", ".")) * 100);
const alsEuro = (cent: number) => (cent % 100 === 0 ? String(cent / 100) : (cent / 100).toFixed(2).replace(".", ","));
const kaartje = "flex flex-col gap-4 rounded-2xl border border-roze bg-creme p-4";
const label = "flex flex-col gap-1 font-bold";
const uitlegTekst = "text-[0.9375rem] font-normal text-gedempt";

const Gegevens = ({ cursus, onOpgeslagen }: { cursus: Cursus; onOpgeslagen: (tekst: string) => void }) => {
  const [naam, setNaam] = useState(cursus.naam);
  const [prijs, setPrijs] = useState(alsEuro(cursus.prijs_cent));
  const [plekken, setPlekken] = useState(String(cursus.plekken ?? ""));
  const [toelichting, setToelichting] = useState(cursus.toelichting);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  const bewaar = async (e: FormEvent) => {
    e.preventDefault();
    const cent = centen(prijs);
    const n = Number(plekken);
    if (!naam.trim()) return setFout("Geef de cursus een naam.");
    if (!Number.isFinite(cent) || cent < 100) return setFout("Vul een prijs in van minstens 1 euro.");
    if (!Number.isInteger(n) || n < 1 || n > 50) return setFout("Kies 1 tot en met 50 plekken.");
    setBezig(true);
    setFout("");
    const { error } = await supabase.rpc("beheer_cursus_opslaan", {
      p_cursus: cursus.id,
      p_naam: naam.trim(),
      p_toelichting: toelichting.trim(),
      p_prijs_cent: cent,
      p_plekken: n,
    });
    setBezig(false);
    if (error) return setFout((error as { details?: string }).details ? error.message : "Opslaan lukte niet. Probeer het zo nog eens.");
    onOpgeslagen(`${naam.trim()} is opgeslagen.`);
  };

  return (
    <form onSubmit={bewaar} noValidate aria-label={`Cursus ${cursus.naam}`} className={kaartje}>
      <p className="m-0 text-gedempt">
        {cursus.lessen.length === 0
          ? "Deze cursus heeft geen lessen in de agenda."
          : `${cursus.lessen.length} lessen: ${cursus.lessen.map(dagKort).join(", ")}.`}{" "}
        {cursus.bezet === 1 ? "Er is 1 deelnemer." : `Er zijn ${cursus.bezet} deelnemers.`}
      </p>
      <label className={label}>
        Naam van de cursus
        <input value={naam} maxLength={60} onChange={(e) => setNaam(e.target.value)} className="invoer font-normal" />
      </label>
      <div className="flex flex-wrap gap-3">
        <label className={`${label} w-32`}>
          Prijs in euro
          <input inputMode="decimal" value={prijs} onChange={(e) => setPrijs(e.target.value)} className="invoer font-normal" />
        </label>
        <label className={`${label} w-32`}>
          Plekken
          <input type="number" inputMode="numeric" min={1} max={50} value={plekken} onChange={(e) => setPlekken(e.target.value)} className="invoer font-normal" />
        </label>
      </div>
      <label className={label}>
        Toelichting bij de prijs
        <textarea value={toelichting} maxLength={300} rows={2} onChange={(e) => setToelichting(e.target.value)} className="invoer resize-y font-normal" />
        <span className={uitlegTekst}>Staat op de boekpagina onder de cursus.</span>
      </label>
      <p className="m-0 text-[0.9375rem] text-gedempt">Een nieuwe prijs geldt voor wie daarna boekt. Data verander je in het rooster.</p>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <button type="submit" disabled={bezig} className="knop-primair cursor-pointer self-start border-0 disabled:opacity-70">
        {bezig ? "Even geduld…" : "Opslaan"}
      </button>
    </form>
  );
};

const Beschrijving = ({ tekst, onOpgeslagen }: { tekst: Tekst; onOpgeslagen: (melding: string) => void }) => {
  const [v, setV] = useState(tekst);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const zet = (k: "titel" | "opzet" | "voor_wie" | "inbegrepen" | "tekst") => (e: { target: { value: string } }) =>
    setV((o) => ({ ...o, [k]: e.target.value }));

  const bewaar = async (e: FormEvent) => {
    e.preventDefault();
    if (!v.titel.trim()) return setFout("Vul een titel in.");
    setBezig(true);
    setFout("");
    const { error } = await supabase
      .from("cursusteksten")
      .update({
        titel: v.titel.trim(),
        opzet: v.opzet.trim(),
        voor_wie: v.voor_wie.trim(),
        inbegrepen: v.inbegrepen.trim(),
        tekst: v.tekst.trim(),
        zichtbaar: v.zichtbaar,
      })
      .eq("id", v.id);
    setBezig(false);
    if (error) return setFout("Opslaan lukte niet. Probeer het zo nog eens.");
    onOpgeslagen(`De beschrijving van ${v.titel.trim()} is opgeslagen.`);
  };

  return (
    <form onSubmit={bewaar} noValidate aria-label={`Beschrijving ${tekst.titel}`} className="flex flex-col gap-4 border-t border-roze p-4">
      <label className={label}>
        Titel
        <input value={v.titel} maxLength={80} onChange={zet("titel")} className="invoer font-normal" />
      </label>
      <label className={label}>
        Opzet
        <input value={v.opzet} maxLength={200} onChange={zet("opzet")} className="invoer font-normal" />
        <span className={uitlegTekst}>De regel onder de titel, bijvoorbeeld het aantal lessen en de duur.</span>
      </label>
      <label className={label}>
        Voor wie
        <textarea value={v.voor_wie} maxLength={1000} rows={3} onChange={zet("voor_wie")} className="invoer resize-y font-normal" />
      </label>
      <label className={label}>
        Inbegrepen
        <textarea value={v.inbegrepen} maxLength={600} rows={2} onChange={zet("inbegrepen")} className="invoer resize-y font-normal" />
      </label>
      <label className={label}>
        Beschrijving
        <textarea value={v.tekst} maxLength={6000} rows={10} onChange={zet("tekst")} className="invoer resize-y font-normal" />
        <span className={uitlegTekst}>Met een lege regel begint een nieuwe alinea.</span>
      </label>
      <label className="flex min-h-[44px] items-center gap-3 font-bold">
        <input type="checkbox" checked={v.zichtbaar} onChange={(e) => setV((o) => ({ ...o, zichtbaar: e.target.checked }))} className="h-6 w-6 accent-magenta" />
        Zichtbaar op de pagina
      </label>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <button type="submit" disabled={bezig} className="knop-primair cursor-pointer self-start border-0 disabled:opacity-70">
        {bezig ? "Even geduld…" : "Opslaan"}
      </button>
    </form>
  );
};

const CursussenBeheer = () => {
  const [cursussen, setCursussen] = useState<Cursus[] | null>(null);
  const [teksten, setTeksten] = useState<Tekst[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [versie, setVersie] = useState(0);

  const laad = useCallback(async () => {
    const [c, t] = await Promise.all([
      supabase.rpc("beheer_cursussen"),
      supabase.from("cursusteksten").select(`${TEKST_KOLOMMEN},zichtbaar`).order("volgorde"),
    ]);
    if (c.error || t.error) return setFout("De cursussen laden niet. Probeer het later opnieuw.");
    setCursussen((c.data ?? []) as Cursus[]);
    setTeksten((t.data ?? []) as unknown as Tekst[]);
  }, []);

  useEffect(() => {
    laad();
  }, [laad, versie]);

  const opgeslagen = (tekst: string) => {
    setMelding(tekst);
    setVersie((v) => v + 1);
  };

  return (
    <div className="flex flex-col gap-5">
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {!cursussen && !fout && <p className="m-0 text-gedempt">Laden…</p>}

      {cursussen && (
        <section aria-labelledby="cursus-gegevens" className="flex flex-col gap-3">
          <h3 id="cursus-gegevens" className="m-0 text-[1.1875rem] font-bold">Naam, prijs en plekken</h3>
          {cursussen.length === 0 && <p className="m-0 text-gedempt">Er staat nog geen cursus in de agenda.</p>}
          {cursussen.map((c) => (
            <Gegevens key={`${c.id}-${versie}`} cursus={c} onOpgeslagen={opgeslagen} />
          ))}
        </section>
      )}

      {teksten && (
        <section aria-labelledby="cursus-teksten" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h3 id="cursus-teksten" className="m-0 text-[1.1875rem] font-bold">Beschrijvingen</h3>
            <p className="m-0 text-gedempt">
              Deze teksten staan op de pagina <Link to="/cursussen">Cursussen en lessen</Link>.
            </p>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {teksten.map((t) => (
              <li key={t.id} className="rounded-2xl border border-roze bg-creme">
                <button
                  type="button"
                  aria-expanded={open === t.id}
                  onClick={() => setOpen(open === t.id ? null : t.id)}
                  className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-4 text-left font-bold text-aubergine"
                  style={{ fontFamily: "inherit", fontSize: "inherit" }}
                >
                  <span>
                    {t.titel}
                    {!t.zichtbaar && <span className="font-normal text-gedempt"> · niet zichtbaar</span>}
                  </span>
                  <span aria-hidden="true" className={open === t.id ? "rotate-180" : ""}>▾</span>
                </button>
                {open === t.id && <Beschrijving key={versie} tekst={t} onOpgeslagen={opgeslagen} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default CursussenBeheer;

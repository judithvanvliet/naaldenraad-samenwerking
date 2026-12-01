import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { datum, tijdvak } from "@/lib/boekmodule";

// Lessen openzetten en sluiten, met per lesmoment de deelnemerslijst. De database bewaakt de regels
// (90 of 120 minuten, start op heel of half uur, capaciteit); dit scherm laat alleen geldige keuzes zien.

export type Deelnemer = {
  boeking_id: string;
  kind: string | null;
  voornaam: string;
  achternaam: string;
  ouder_voornaam: string;
  ouder_telefoon: string;
  ouder_email: string;
};

export type RoosterMoment = {
  id: string;
  les: string;
  doelgroep: "volwassenen" | "kinderen";
  duur_minuten: number;
  begint_op: string;
  status: "open" | "dicht";
  capaciteit: number;
  bezet: number;
  deelnemers: Deelnemer[];
};

type Lessoort = { id: string; naam: string; doelgroep: "volwassenen" | "kinderen"; duur_minuten: number; max_deelnemers: number; lesblok_id: string | null };
type Blok = { id: string; titel: string };

const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
const knop =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:opacity-60";
const FOUT = "Er ging iets mis. Probeer het opnieuw.";

// Starttijden op hele en halve uren tussen 8.00 en 21.00 uur.
const TIJDEN = Array.from({ length: 27 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** Datum (jjjj-mm-dd) en tijd (uu:mm) in Nederlandse tijd naar een ISO-tijdstip. */
function naarIso(d: string, t: string): string {
  // Bepaal de afwijking van Amsterdam op die dag door het tijdstip als UTC te lezen en terug te rekenen.
  const alsUtc = new Date(`${d}T${t}:00Z`);
  const inAmsterdam = new Date(alsUtc.toLocaleString("en-US", { timeZone: "Europe/Amsterdam" }));
  const inUtc = new Date(alsUtc.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(alsUtc.getTime() - (inAmsterdam.getTime() - inUtc.getTime())).toISOString();
}

const NieuweLessoort = ({ blokken, onKlaar }: { blokken: Blok[]; onKlaar: () => void }) => {
  const [naam, setNaam] = useState("");
  const [doelgroep, setDoelgroep] = useState<"kinderen" | "volwassenen">("kinderen");
  const [max, setMax] = useState(6);
  const [blok, setBlok] = useState("");
  const [toelichting, setToelichting] = useState("");
  const [fout, setFout] = useState("");

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (!naam.trim()) return setFout("Geef de les een naam.");
    const { error } = await supabase.from("lessoorten").insert({
      naam: naam.trim(), doelgroep, duur_minuten: doelgroep === "kinderen" ? 90 : 120, max_deelnemers: max,
      lesblok_id: blok || null, toelichting: toelichting.trim(),
    });
    if (error) return setFout(error.code === "23505" ? "Er bestaat al een les met deze naam." : FOUT);
    onKlaar();
  };

  return (
    <form onSubmit={opslaan} noValidate className="flex flex-col gap-3 rounded-xl border border-roze p-4">
      <h4 className="m-0 font-bold">Nieuwe soort les</h4>
      <div className="flex flex-col gap-1"><label htmlFor="rv-1" className="font-semibold">Naam</label>
        <input id="rv-1" value={naam} onChange={(e) => setNaam(e.target.value)} maxLength={60} className="invoer font-normal" placeholder="Kids-proefworkshop" />
      </div>
      <div className="flex flex-col gap-1"><label htmlFor="rv-2" className="font-semibold">Voor wie</label>
        <select id="rv-2" value={doelgroep} onChange={(e) => { const d = e.target.value as "kinderen" | "volwassenen"; setDoelgroep(d); setMax(d === "kinderen" ? 6 : 8); }} className="invoer font-normal">
          <option value="kinderen">Kinderen (1,5 uur)</option>
          <option value="volwassenen">Volwassenen (2 uur)</option>
        </select>
      </div>
      <div className="flex flex-col gap-1"><label htmlFor="rv-3" className="font-semibold">Maximaal aantal deelnemers</label>
        <input id="rv-3" type="number" min={1} max={20} value={max} onChange={(e) => setMax(Number(e.target.value))} className="invoer font-normal" />
      </div>
      <div className="flex flex-col gap-1"><label htmlFor="rv-4" className="font-semibold">Hoort bij lesblok op de site</label>
        <select id="rv-4" value={blok} onChange={(e) => setBlok(e.target.value)} className="invoer font-normal">
          <option value="">(geen)</option>
          {blokken.map((b) => <option key={b.id} value={b.id}>{b.titel}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1"><label htmlFor="rv-5" className="font-semibold">Korte toelichting bij de data (niet verplicht)</label>
        <input id="rv-5" value={toelichting} onChange={(e) => setToelichting(e.target.value)} maxLength={600} className="invoer font-normal" placeholder="Gratis, materiaal is aanwezig" />
      </div>
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <button type="submit" className={`${knop} self-start`}>Opslaan</button>
    </form>
  );
};

const NieuwMoment = ({ soorten, onKlaar }: { soorten: Lessoort[]; onKlaar: (m: string) => void }) => {
  const [keuze, setSoort] = useState("");
  const [dag, setDag] = useState("");
  const [tijd, setTijd] = useState("14:00");
  const [open, setOpen] = useState(true);
  const [fout, setFout] = useState("");
  // De soorten komen later binnen dan het formulier; zonder keuze geldt de eerste.
  const soort = keuze || soorten[0]?.id || "";
  const gekozen = soorten.find((s) => s.id === soort);

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (!gekozen) return setFout("Kies een soort les.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dag)) return setFout("Kies een datum.");
    const begint = naarIso(dag, tijd);
    if (new Date(begint).getTime() <= Date.now()) return setFout("Kies een moment in de toekomst.");
    const { error } = await supabase.from("lesmomenten").insert({
      lessoort_id: gekozen.id, begint_op: begint, capaciteit: gekozen.max_deelnemers, status: open ? "open" : "dicht",
    });
    if (error) return setFout(error.code === "23505" ? "Deze les staat op dat moment al in het rooster." : FOUT);
    setDag("");
    onKlaar(`${gekozen.naam} op ${datum(begint)} staat in het rooster${open ? " en is open voor aanmelden" : ""}.`);
  };

  if (!soorten.length) return null;
  return (
    <form onSubmit={opslaan} noValidate className="flex flex-col gap-3 rounded-xl border border-roze p-4">
      <h4 className="m-0 font-bold">Les in het rooster zetten</h4>
      <div className="flex flex-col gap-1"><label htmlFor="rv-6" className="font-semibold">Soort les</label>
        <select id="rv-6" value={soort} onChange={(e) => setSoort(e.target.value)} className="invoer font-normal">
          {soorten.map((s) => <option key={s.id} value={s.id}>{s.naam} ({s.duur_minuten === 90 ? "1,5 uur" : "2 uur"}, max {s.max_deelnemers})</option>)}
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1"><label htmlFor="rv-7" className="font-semibold">Datum</label>
          <input id="rv-7" type="date" value={dag} onChange={(e) => setDag(e.target.value)} className="invoer font-normal" />
        </div>
        <div className="flex flex-col gap-1"><label htmlFor="rv-8" className="font-semibold">Begintijd</label>
          <select id="rv-8" value={tijd} onChange={(e) => setTijd(e.target.value)} className="invoer font-normal">
            {TIJDEN.map((t) => <option key={t} value={t}>{t.replace(":", ".")} uur</option>)}
          </select>
        </div>
      </div>
      <label className="flex min-h-[44px] items-center gap-3">
        <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} className="h-5 w-5" />
        Meteen open voor aanmelden
      </label>
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <button type="submit" className={`${knop} self-start`}>Toevoegen</button>
    </form>
  );
};

const Rooster = () => {
  const [rooster, setRooster] = useState<RoosterMoment[] | null>(null);
  const [soorten, setSoorten] = useState<Lessoort[]>([]);
  const [blokken, setBlokken] = useState<Blok[]>([]);
  const [nieuweSoort, setNieuweSoort] = useState(false);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");

  const laad = useCallback(async () => {
    const [r, s, b] = await Promise.all([
      supabase.rpc("beheer_rooster"),
      supabase.from("lessoorten").select("id, naam, doelgroep, duur_minuten, max_deelnemers, lesblok_id").order("naam"),
      supabase.from("lesblokken").select("id, titel").order("volgorde"),
    ]);
    if (r.error || s.error || b.error) return setFout(FOUT);
    setRooster((r.data as RoosterMoment[]) ?? []);
    setSoorten((s.data as Lessoort[]) ?? []);
    setBlokken((b.data as Blok[]) ?? []);
  }, []);

  useEffect(() => { laad(); }, [laad]);

  const wissel = async (m: RoosterMoment) => {
    const status = m.status === "open" ? "dicht" : "open";
    const { error } = await supabase.from("lesmomenten").update({ status }).eq("id", m.id);
    if (error) return setFout(FOUT);
    setMelding(`${m.les} op ${datum(m.begint_op)} staat nu ${status === "open" ? "open voor aanmelden" : "dicht"}.`);
    laad();
  };

  const verwijder = async (m: RoosterMoment) => {
    if (!window.confirm(`${m.les} op ${datum(m.begint_op)} uit het rooster halen?`)) return;
    const { error } = await supabase.from("lesmomenten").delete().eq("id", m.id);
    if (error) return setFout(error.code === "23503" ? "Deze les heeft (of had) aanmeldingen. Zet hem dicht in plaats van hem te verwijderen." : FOUT);
    setMelding("De les is uit het rooster gehaald.");
    laad();
  };

  return (
    <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="kop-rooster">
      <h2 id="kop-rooster" className="kop-h2">Rooster en deelnemers</h2>
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>

      <NieuwMoment soorten={soorten} onKlaar={(t) => { setMelding(t); laad(); }} />
      {nieuweSoort ? (
        <NieuweLessoort blokken={blokken} onKlaar={() => { setNieuweSoort(false); setMelding("De nieuwe soort les is opgeslagen."); laad(); }} />
      ) : (
        <button type="button" onClick={() => setNieuweSoort(true)} className={`${knop} self-start`}>Nieuwe soort les</button>
      )}

      {rooster === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}
      {rooster && rooster.length === 0 && <p className="m-0 text-gedempt">Er staan nog geen lessen in het rooster.</p>}
      {rooster && rooster.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {rooster.map((m) => (
            <li key={m.id} className="flex flex-col gap-3 rounded-xl border border-roze p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-col">
                  <span className="font-bold">{m.les}</span>
                  <span>{datum(m.begint_op)}, {tijdvak(m.begint_op, m.duur_minuten)}</span>
                  <span className="text-gedempt">{m.status === "open" ? "Open" : "Dicht"} · {m.deelnemers.length} aangemeld · {m.capaciteit - m.bezet} vrij van {m.capaciteit}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => wissel(m)} className={knop}>{m.status === "open" ? "Dicht zetten" : "Open zetten"}</button>
                  {m.deelnemers.length > 0 && <Link to={`/beheer/afdruk/${m.id}`} className={`${knop} no-underline`}>Afdrukken</Link>}
                  {m.bezet === 0 && m.deelnemers.length === 0 && <button type="button" onClick={() => verwijder(m)} className={knop}>Verwijderen</button>}
                </div>
              </div>
              {m.deelnemers.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-[0.9375rem]">
                    <caption className="sr-only">Deelnemers {m.les} {datum(m.begint_op)}</caption>
                    <thead>
                      <tr className="border-b border-roze">
                        <th scope="col" className="py-2 pr-3">Deelnemer</th>
                        <th scope="col" className="py-2 pr-3">Ouder</th>
                        <th scope="col" className="py-2 pr-3">Telefoon</th>
                        <th scope="col" className="py-2">E-mail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {m.deelnemers.map((d) => (
                        <tr key={d.boeking_id} className="border-b border-roze/60">
                          <td className="py-2 pr-3 font-semibold">{d.voornaam}</td>
                          <td className="py-2 pr-3">{d.kind ? d.ouder_voornaam : "zelf"}</td>
                          <td className="py-2 pr-3"><a href={`tel:${d.ouder_telefoon.replace(/[^+0-9]/g, "")}`}>{d.ouder_telefoon}</a></td>
                          <td className="py-2 break-all"><a href={`mailto:${d.ouder_email}`}>{d.ouder_email}</a></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default Rooster;

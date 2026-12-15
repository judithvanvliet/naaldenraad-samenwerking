import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { datum, euro, type ActieDoel, type EigenActie } from "@/lib/boeken";
import { sleutel } from "@/lib/kalender";

// Acties die Judith zelf toevoegt (overleg 15-12): een naam, een korting in procenten of euro's en een laatste dag.
// Iedereen die koopt krijgt de korting vanzelf. Acties tellen niet op: de hoogste korting geldt.

type Rij = EigenActie & { aan: boolean };
const DOEL: Record<ActieDoel, string> = { losse_les: "Losse lessen", strippenkaart: "Strippenkaarten", cursus: "Cursussen" };
const LEEG = { naam: "", geldt_voor: "losse_les" as ActieDoel, soort: "procent" as "procent" | "euro", korting: "", tot: "" };
const label = "flex flex-col gap-1 font-bold";
const knopKlein =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 text-[0.9375rem] font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:opacity-60";

const EigenActies = () => {
  const [rijen, setRijen] = useState<Rij[] | null>(null);
  const [nieuw, setNieuw] = useState<typeof LEEG | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const vandaag = sleutel(new Date());

  const laad = useCallback(async () => {
    const { data, error } = await supabase.from("eigen_acties").select("id, naam, geldt_voor, procent, korting_cent, tot, aan").order("tot", { ascending: false });
    if (error) return setFout("Je eigen acties laden niet. Probeer het later opnieuw.");
    setRijen((data ?? []) as Rij[]);
  }, []);
  useEffect(() => {
    laad();
  }, [laad]);

  const voegToe = async (e: FormEvent) => {
    e.preventDefault();
    if (!nieuw) return;
    const naam = nieuw.naam.trim();
    const getal = Number(nieuw.korting.trim().replace(",", "."));
    if (!naam) return setFout("Geef de actie een naam.");
    if (nieuw.soort === "procent" && (!Number.isInteger(getal) || getal < 1 || getal > 90)) return setFout("Kies een percentage van 1 tot en met 90.");
    if (nieuw.soort === "euro" && (!Number.isFinite(getal) || getal < 1 || getal > 1000)) return setFout("Kies een korting van minstens 1 euro.");
    if (!nieuw.tot) return setFout("Kies de laatste dag van de actie.");
    if (nieuw.tot < vandaag) return setFout("De laatste dag is al geweest.");
    setBezig(true);
    setFout("");
    setMelding("");
    const { error } = await supabase.from("eigen_acties").insert({
      naam,
      geldt_voor: nieuw.geldt_voor,
      procent: nieuw.soort === "procent" ? getal : null,
      korting_cent: nieuw.soort === "euro" ? Math.round(getal * 100) : null,
      tot: nieuw.tot,
      aan: true,
    });
    setBezig(false);
    if (error) return setFout("Opslaan lukte niet. Probeer het zo nog eens.");
    setNieuw(null);
    setMelding(`${naam} loopt nu tot en met ${datum(`${nieuw.tot}T12:00:00Z`)}.`);
    laad();
  };

  const zet = async (r: Rij, aan: boolean) => {
    setBezig(true);
    setFout("");
    const { error } = await supabase.from("eigen_acties").update({ aan }).eq("id", r.id);
    setBezig(false);
    if (error) return setFout("Dat lukte niet. Probeer het zo nog eens.");
    setMelding(`${r.naam} staat nu ${aan ? "aan" : "uit"}.`);
    laad();
  };

  const verwijder = async (r: Rij) => {
    if (!window.confirm(`De actie ${r.naam} verwijderen?`)) return;
    setBezig(true);
    setFout("");
    const { error } = await supabase.from("eigen_acties").delete().eq("id", r.id);
    setBezig(false);
    // De database houdt een actie vast waar al mee is betaald; die blijft in de administratie staan.
    if (error) return setFout("Deze actie is al gebruikt bij een betaling en blijft daarom bewaard. Je kunt hem wel uitzetten.");
    setMelding(`${r.naam} is verwijderd.`);
    laad();
  };

  return (
    <section aria-labelledby="eigen-acties" className="flex flex-col gap-3 border-t border-roze pt-5">
      <div className="flex flex-col gap-1">
        <h3 id="eigen-acties" className="m-0 text-[1.1875rem] font-bold">Je eigen acties</h3>
        <p className="m-0 text-gedempt">
          Iedereen die koopt krijgt de korting vanzelf, tot en met de laatste dag. Lopen er meer acties tegelijk, dan geldt de hoogste korting.
        </p>
      </div>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {rijen && rijen.length > 0 && (
        <ul aria-label="Je eigen acties" className="m-0 flex list-none flex-col gap-2 p-0">
          {rijen.map((r) => {
            const voorbij = r.tot < vandaag;
            return (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-roze bg-creme p-4">
                <span className="flex min-w-[12rem] flex-1 flex-col">
                  <span className="font-bold [overflow-wrap:anywhere]">{r.naam}</span>
                  <span className="text-gedempt">
                    {DOEL[r.geldt_voor]} · {r.procent ? `${r.procent}%` : euro(r.korting_cent ?? 0)} korting
                  </span>
                  <span className="text-[0.9375rem] font-semibold text-aubergine">
                    {voorbij ? "Voorbij" : r.aan ? "Loopt" : "Staat uit"}, laatste dag {datum(`${r.tot}T12:00:00Z`)}
                  </span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {!voorbij && (
                    <button type="button" disabled={bezig} onClick={() => zet(r, !r.aan)} aria-label={`${r.naam} ${r.aan ? "uitzetten" : "aanzetten"}`} className={knopKlein}>
                      {r.aan ? "Uitzetten" : "Aanzetten"}
                    </button>
                  )}
                  <button type="button" disabled={bezig} onClick={() => verwijder(r)} aria-label={`${r.naam} verwijderen`} className={knopKlein}>Verwijderen</button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {!nieuw && (
        <button
          type="button"
          onClick={() => {
            setMelding("");
            setNieuw(LEEG);
          }}
          className="knop-primair cursor-pointer self-start border-0"
        >
          Nieuwe actie
        </button>
      )}
      {nieuw && (
        <form onSubmit={voegToe} noValidate aria-label="Nieuwe actie" className="flex flex-col gap-4 rounded-2xl border border-roze p-4">
          <label className={label}>
            Naam van de actie
            <input autoFocus value={nieuw.naam} maxLength={60} onChange={(e) => setNieuw({ ...nieuw, naam: e.target.value })} className="invoer font-normal" />
            <span className="text-[0.9375rem] font-normal text-gedempt">Deze naam zien klanten op de boekpagina.</span>
          </label>
          <div className="flex flex-wrap gap-3">
            <label className={`${label} min-w-[11rem] flex-1`}>
              Geldt voor
              <select value={nieuw.geldt_voor} onChange={(e) => setNieuw({ ...nieuw, geldt_voor: e.target.value as ActieDoel })} className="invoer font-normal">
                {Object.entries(DOEL).map(([id, naam]) => (
                  <option key={id} value={id}>{naam}</option>
                ))}
              </select>
            </label>
            <label className={`${label} w-28`}>
              Korting
              <input inputMode="decimal" value={nieuw.korting} onChange={(e) => setNieuw({ ...nieuw, korting: e.target.value })} className="invoer font-normal" />
            </label>
            <label className={`${label} w-32`}>
              In
              <select value={nieuw.soort} onChange={(e) => setNieuw({ ...nieuw, soort: e.target.value as "procent" | "euro" })} className="invoer font-normal">
                <option value="procent">procent</option>
                <option value="euro">euro</option>
              </select>
            </label>
            <label className={label}>
              Laatste dag
              <input type="date" min={vandaag} value={nieuw.tot} onChange={(e) => setNieuw({ ...nieuw, tot: e.target.value })} className="invoer font-normal" />
            </label>
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">{bezig ? "Even geduld…" : "Actie starten"}</button>
            <button
              type="button"
              onClick={() => {
                setNieuw(null);
                setFout("");
              }}
              className={knopKlein}
            >
              Annuleren
            </button>
          </div>
        </form>
      )}
    </section>
  );
};

export default EigenActies;

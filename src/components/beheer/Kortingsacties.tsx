import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { datum, euro } from "@/lib/boeken";
import EigenActies from "@/components/beheer/EigenActies";

// Openingsacties (migratie 20261210000100). Judith zet elke actie aan of uit, met een laatste dag als ze dat wil.
// De bedragen en het percentage komen uit haar antwoord op het blad Vragen (v-korting) en zijn hier aan te passen.

type ActieId = "kaart_drie" | "strip_procent" | "tweede_les";
type Actie = {
  id: ActieId;
  aan: boolean;
  tot: string | null;
  procent: number | null;
  korting_cent: number | null;
  code_geldig_dagen: number | null;
};
type Code = { gebruikt_door_betaling_id: string | null };

const VOLGORDE: ActieId[] = ["kaart_drie", "strip_procent", "tweede_les"];
const TITEL: Record<ActieId, string> = {
  kaart_drie: "Strippenkaart van drie lessen",
  strip_procent: "Korting op een strippenkaart",
  tweede_les: "Korting op een volgende losse les",
};
const UITLEG: Record<ActieId, string> = {
  kaart_drie: "De kaarten van drie lessen voor volwassenen en voor de Kids Studio zijn alleen te koop als deze actie aan staat.",
  strip_procent: "Eén keer per e-mailadres, op een gewone strippenkaart naar keuze. Niet op de kaart van drie lessen.",
  tweede_les:
    "Wie een losse les betaalt, krijgt een code voor een volgende losse les. Zelf gebruiken of aan een vriend of vriendin geven mag allebei. Een code blijft geldig tot zijn eigen einddatum, ook als je de actie uitzet.",
};

const knop =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-aubergine px-5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";

const ActieKaart = ({ actie, onOpgeslagen }: { actie: Actie; onOpgeslagen: (tekst: string) => void }) => {
  const [aan, setAan] = useState(actie.aan);
  const [tot, setTot] = useState(actie.tot ?? "");
  const [procent, setProcent] = useState(String(actie.procent ?? ""));
  const [euros, setEuros] = useState(actie.korting_cent != null ? String(actie.korting_cent / 100).replace(".", ",") : "");
  const [dagen, setDagen] = useState(String(actie.code_geldig_dagen ?? ""));
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  const bewaar = async () => {
    setFout("");
    const wijziging: Partial<Actie> = { aan, tot: tot || null };
    if (actie.id === "strip_procent") {
      const p = Number(procent);
      if (!Number.isInteger(p) || p < 1 || p > 90) return setFout("Kies een percentage van 1 tot en met 90.");
      wijziging.procent = p;
    }
    if (actie.id === "tweede_les") {
      const cent = Math.round(Number(euros.replace(",", ".")) * 100);
      if (!Number.isFinite(cent) || cent < 100 || cent > 100000) return setFout("Kies een korting van minstens 1 euro.");
      const d = Number(dagen);
      if (!Number.isInteger(d) || d < 7 || d > 365) return setFout("Een code is 7 tot en met 365 dagen geldig.");
      wijziging.korting_cent = cent;
      wijziging.code_geldig_dagen = d;
    }
    setBezig(true);
    const { error } = await supabase.from("kortingsacties").update(wijziging).eq("id", actie.id);
    setBezig(false);
    if (error) return setFout("Opslaan lukte niet. Probeer het zo nog eens.");
    onOpgeslagen(`${TITEL[actie.id]} staat nu ${aan ? "aan" : "uit"}${aan && tot ? ` tot en met ${datum(`${tot}T12:00:00Z`)}` : ""}.`);
  };

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-roze bg-creme p-4">
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-[1.1875rem] font-bold">{TITEL[actie.id]}</h3>
        <p className="m-0 text-gedempt">{UITLEG[actie.id]}</p>
      </div>
      <label className="flex items-center gap-3 font-bold">
        <input type="checkbox" checked={aan} onChange={(e) => setAan(e.target.checked)} className="h-6 w-6 accent-magenta" />
        Actie aan
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 font-bold">
          Laatste dag
          <input type="date" value={tot} onChange={(e) => setTot(e.target.value)} className="invoer font-normal" />
          <span className="text-[0.9375rem] font-normal text-gedempt">Leeg: tot je hem uitzet.</span>
        </label>
        {actie.id === "strip_procent" && (
          <label className="flex w-32 flex-col gap-1 font-bold">
            Korting in %
            <input type="number" inputMode="numeric" min={1} max={90} value={procent} onChange={(e) => setProcent(e.target.value)} className="invoer font-normal" />
          </label>
        )}
        {actie.id === "tweede_les" && (
          <>
            <label className="flex w-32 flex-col gap-1 font-bold">
              Korting in euro
              <input inputMode="decimal" value={euros} onChange={(e) => setEuros(e.target.value)} className="invoer font-normal" />
            </label>
            <label className="flex w-36 flex-col gap-1 font-bold">
              Code geldig (dagen)
              <input type="number" inputMode="numeric" min={7} max={365} value={dagen} onChange={(e) => setDagen(e.target.value)} className="invoer font-normal" />
            </label>
          </>
        )}
      </div>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <button type="button" disabled={bezig} onClick={bewaar} className={`${knop} self-start`}>
        {bezig ? "Even geduld…" : "Opslaan"}
      </button>
    </li>
  );
};

const Kortingsacties = () => {
  const [acties, setActies] = useState<Actie[] | null>(null);
  const [codes, setCodes] = useState<Code[]>([]);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [versie, setVersie] = useState(0);

  const laad = useCallback(async () => {
    const [a, c] = await Promise.all([
      supabase.from("kortingsacties").select("id, aan, tot, procent, korting_cent, code_geldig_dagen"),
      supabase.from("kortingscodes").select("gebruikt_door_betaling_id"),
    ]);
    if (a.error) return setFout("De acties laden niet. Probeer het later opnieuw.");
    const rijen = (a.data ?? []) as Actie[];
    setActies(VOLGORDE.map((id) => rijen.find((r) => r.id === id)).filter((r): r is Actie => !!r));
    setCodes(c.error ? [] : ((c.data ?? []) as Code[]));
  }, []);

  useEffect(() => {
    laad();
  }, [laad, versie]);

  const gebruikt = codes.filter((c) => c.gebruikt_door_betaling_id).length;

  return (
    <div className="flex flex-col gap-4">
      <p className="m-0">
        Zet een actie aan of uit en kies eventueel de laatste dag. Op de boekpagina zien bezoekers alleen de acties die aan staan.
      </p>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {!acties && !fout && <p className="m-0 text-gedempt">Laden…</p>}
      {acties && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {acties.map((a) => (
            <ActieKaart
              key={`${a.id}-${versie}`}
              actie={a}
              onOpgeslagen={(tekst) => {
                setMelding(tekst);
                setVersie((v) => v + 1);
              }}
            />
          ))}
        </ul>
      )}
      {acties && (
        <p className="m-0 text-gedempt" data-testid="codes-telling">
          {codes.length === 0
            ? "Er zijn nog geen kortingscodes uitgegeven."
            : `${codes.length === 1 ? "1 kortingscode" : `${codes.length} kortingscodes`} uitgegeven, waarvan ${gebruikt} gebruikt of in een betaling.`}
          {acties.find((a) => a.id === "tweede_les")?.korting_cent != null &&
            ` Een code geeft nu ${euro(acties.find((a) => a.id === "tweede_les")!.korting_cent!)} korting.`}
        </p>
      )}
      <EigenActies />
    </div>
  );
};

export default Kortingsacties;

import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Kader, { kaart, knopPrimair, knopSecundair } from "@/components/boeken/Kader";
import Agenda from "@/components/boeken/Agenda";
import {
  agendaItems,
  BoekFout,
  dagEnTijd,
  datum,
  haalAanbod,
  haalOverzicht,
  isCode,
  onthoudCode,
  tijdvak,
  verzet,
  zegAf,
  type Aanbod,
  type MijnBoeking,
  type Overzicht,
} from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";
import { cn } from "@/lib/utils";

const STATUS: Record<MijnBoeking["status"], string> = {
  geboekt: "Geboekt",
  afgezegd: "Op tijd afgezegd",
  te_laat_afgezegd: "Te laat afgezegd",
  niet_gekomen: "Niet gekomen",
  les_afgezegd: "Les gaat niet door",
};

const MijnLessen = () => {
  useNoindex("Mijn lessen – Naald&Raad");
  const { code } = useParams();
  const [mijn, setMijn] = useState<Overzicht | null>(null);
  const [aanbod, setAanbod] = useState<Aanbod | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  // Welke boeking wacht op een bevestiging (afzeggen) of op de keuze van een andere les (verzetten).
  const [vraag, setVraag] = useState<{ soort: "afzeggen" | "verzetten"; boeking: MijnBoeking } | null>(null);

  const laad = useCallback(async () => {
    if (!isCode(code)) return setFout("Deze link klopt niet.");
    try {
      const [o, a] = await Promise.all([haalOverzicht(code), haalAanbod()]);
      setMijn(o);
      setAanbod(a);
      onthoudCode(code);
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "Je lessen laden niet.");
    }
  }, [code]);

  useEffect(() => {
    laad();
  }, [laad]);

  const doe = async (actie: () => Promise<string>) => {
    setBezig(true);
    setFout("");
    setMelding("");
    try {
      setMelding(await actie());
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "Dat lukte niet.");
    }
    setVraag(null);
    await laad();
    setBezig(false);
  };

  const bevestigAfzeggen = (b: MijnBoeking) =>
    doe(async () => {
      const { op_tijd } = await zegAf(code!, b.id);
      if (!op_tijd) return `Je hebt ${b.les} afgezegd. Dat was binnen ${mijn?.afzegtermijn_uren ?? 24} uur voor de les, dus ${b.betaalwijze === "strip" ? "de strip is van je kaart af" : "je krijgt het lesgeld niet terug"}.`;
      return b.betaalwijze === "strip"
        ? `Je hebt ${b.les} afgezegd. De strip staat weer op je kaart.`
        : `Je hebt ${b.les} afgezegd. Het lesgeld krijg je niet terug.`;
    });

  const bevestigVerzetten = (b: MijnBoeking, nieuw: string, tekst: string) =>
    doe(async () => {
      await verzet(code!, b.id, nieuw);
      return b.betaalwijze === "strip" ? `Verzet naar ${tekst}. Dat kostte geen extra strip.` : `Verzet naar ${tekst}. Je hoeft niet opnieuw te betalen.`;
    });

  const uren = mijn?.afzegtermijn_uren ?? 24;
  const nu = Date.now();
  const komend = (mijn?.boekingen ?? []).filter((b) => new Date(b.begint_op).getTime() > nu && b.status === "geboekt");
  const eerder = (mijn?.boekingen ?? []).filter((b) => !komend.includes(b)).reverse();
  const strippen = (mijn?.kaarten ?? []).filter((k) => !k.verlopen).reduce((som, k) => som + k.saldo, 0);
  const geboekt = new Set(komend.map((b) => b.lesmoment_id));

  return (
    <Kader titel={mijn ? `Mijn lessen · ${mijn.voornaam}` : "Mijn lessen"} proef={aanbod?.proefmodus ?? false}>
      <p role="alert" className={fout ? `${kaart} m-0 font-semibold text-fout` : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? `${kaart} m-0 font-semibold text-aubergine` : "sr-only"}>{melding}</p>
      {!mijn && !fout && <p className="m-0">Laden…</p>}

      {mijn && (
        <>
          <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="saldo-kop">
            <h2 id="saldo-kop" className="kop-h2">
              {strippen === 0 ? "Geen strippen" : strippen === 1 ? "Nog 1 strip" : `Nog ${strippen} strippen`}
            </h2>
            {mijn.kaarten.length === 0 && <p className="m-0 text-gedempt">Je hebt nog geen strippenkaart.</p>}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {mijn.kaarten.map((k) => (
                <li key={k.id} className="flex flex-col rounded-2xl border border-roze bg-creme p-4">
                  <span className="font-bold">{k.naam}</span>
                  <span className={cn(k.verlopen ? "font-semibold text-fout" : "text-gedempt")}>
                    {k.saldo} van {k.strippen_totaal} strippen over · {k.verlopen ? "verlopen op" : "geldig tot en met"} {datum(k.geldig_tot)}
                  </span>
                </li>
              ))}
            </ul>
            <Link to="/boeken" className={`${strippen > 0 ? knopPrimair : knopSecundair} self-start`}>
              {strippen > 0 ? "Les boeken" : "Naar de agenda en de strippenkaarten"}
            </Link>
          </section>

          <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="komend-kop">
            <h2 id="komend-kop" className="kop-h2">Je komende lessen</h2>
            {komend.length === 0 && <p className="m-0 text-gedempt">Je hebt nog geen les geboekt.</p>}
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {komend.map((b) => {
                const open = vraag?.boeking.id === b.id ? vraag.soort : null;
                return (
                  <li key={b.id} className="flex flex-col gap-3 rounded-2xl border border-roze bg-creme p-4">
                    <div className="flex flex-col">
                      <span className="font-bold">{b.les}</span>
                      <span>
                        {dagEnTijd(b.begint_op).replace(/ om .*/, "")}, {tijdvak(b.begint_op, b.duur_minuten)}
                      </span>
                      <span className={cn("text-[0.9375rem]", b.kan_kosteloos || b.betaalwijze === "cursus" ? "text-gedempt" : "font-semibold text-fout")}>
                        {b.betaalwijze === "cursus"
                          ? "Deze les hoort bij je cursus. Afzeggen of verzetten kan niet zelf."
                          : b.kan_kosteloos
                          ? b.betaalwijze === "strip"
                            ? `Kosteloos afzeggen of verzetten kan tot ${dagEnTijd(b.kosteloos_tot)}.`
                            : `Kosteloos verzetten kan tot ${dagEnTijd(b.kosteloos_tot)}. Bij afzeggen krijg je het lesgeld niet terug.`
                          : `Kosteloos afzeggen kan niet meer. Zeg je nu af, dan ${b.betaalwijze === "strip" ? "blijft de strip weg" : "krijg je het lesgeld niet terug"}.`}
                      </span>
                    </div>

                    {!open && b.kan_afzeggen && (
                      <div className="flex flex-wrap gap-2">
                        {b.kan_kosteloos && (
                          <button type="button" disabled={bezig} onClick={() => setVraag({ soort: "verzetten", boeking: b })} className={knopSecundair}>
                            Verzetten
                          </button>
                        )}
                        <button type="button" disabled={bezig} onClick={() => setVraag({ soort: "afzeggen", boeking: b })} className={knopSecundair}>
                          Afzeggen
                        </button>
                      </div>
                    )}

                    {open === "afzeggen" && (
                      <div className="flex flex-col gap-3 rounded-xl bg-white p-4">
                        <p className="m-0 font-semibold">
                          {b.kan_kosteloos
                            ? b.betaalwijze === "strip"
                              ? "Weet je het zeker? Je krijgt je strip terug."
                              : "Weet je het zeker? Je krijgt het lesgeld niet terug. Verzetten naar een andere les kan nu nog wel kosteloos."
                            : b.betaalwijze === "strip"
                              ? `Weet je het zeker? De les begint binnen ${uren} uur, dus je strip krijg je niet terug.`
                              : `Weet je het zeker? De les begint binnen ${uren} uur, dus je krijgt het lesgeld niet terug.`}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={bezig} onClick={() => bevestigAfzeggen(b)} className={knopPrimair}>Ja, zeg af</button>
                          <button type="button" disabled={bezig} onClick={() => setVraag(null)} className={knopSecundair}>Nee, laat staan</button>
                        </div>
                      </div>
                    )}

                    {open === "verzetten" && aanbod && (
                      <div className="flex flex-col gap-3 rounded-xl bg-white p-4">
                        <p className="m-0 font-semibold">Kies de les waar je naartoe wilt.</p>
                        <Agenda
                          plat
                          items={agendaItems({
                            cursussen: [],
                            agenda: aanbod.agenda.filter(
                            (l) =>
                              l.status === "gepland" &&
                              l.vrij > 0 &&
                              !geboekt.has(l.id) &&
                              l.doelgroep === b.doelgroep &&
                              // Met een strip naar elke les waar de kaart voor geldt, een losse les naar een les met dezelfde prijs.
                              (b.betaalwijze === "strip" ? l.strip_geldig : l.prijs_cent === b.prijs_cent),
                            ),
                          })}
                          leeg="Er is nu geen andere les met een vrije plek."
                          actie={(item) => (
                            <button type="button" disabled={bezig} onClick={() => bevestigVerzetten(b, item.id, `${item.naam}, ${dagEnTijd(item.begint_op)}`)} className={knopSecundair}>
                              Hierheen
                            </button>
                          )}
                        />
                        <button type="button" disabled={bezig} onClick={() => setVraag(null)} className={`${knopSecundair} self-start`}>Toch niet</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {eerder.length > 0 && (
            <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="eerder-kop">
              <h2 id="eerder-kop" className="kop-h2">Eerder</h2>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {eerder.map((b) => (
                  <li key={b.id} className="flex flex-wrap justify-between gap-x-4 border-b border-roze py-2 last:border-0">
                    <span>
                      {b.les}, {dagEnTijd(b.begint_op)}
                    </span>
                    <span className="font-semibold text-gedempt">
                      {b.status === "geboekt" ? "Geweest" : STATUS[b.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="m-0 text-[0.9375rem] text-gedempt">
            Deze pagina is van jou. Wie de link heeft, kan je lessen zien en afzeggen, dus deel hem niet.
          </p>
        </>
      )}
    </Kader>
  );
};

export default MijnLessen;

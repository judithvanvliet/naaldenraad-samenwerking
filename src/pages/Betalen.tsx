import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Kader, { kaart, knopPrimair, knopSecundair } from "@/components/boeken/Kader";
import { BoekFout, bekijkBetaling, dagEnTijd, datum, euro, isCode, onthoudCode, rondProefbetalingAf, tijd, type Betaling } from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";

// Hier komt de bezoeker terug van Mollie. De terugkeer zegt niets over de uitkomst: die meldt Mollie zelf aan de
// server (mollie-webhook). Staat de betaling nog open, dan vragen we de status een paar minuten opnieuw op.
// In proefmodus (alleen lokaal) is dit een nagebootst betaalscherm met knoppen voor de uitkomst.
const WACHT_MS = 3000;
const WACHT_POGINGEN = 40; // ongeveer twee minuten

const Betalen = () => {
  useNoindex("Betalen – Naald&Raad");
  const { id } = useParams();
  const [betaling, setBetaling] = useState<Betaling | null>(null);
  const [fout, setFout] = useState("");
  const [bezig, setBezig] = useState(false);
  const [pogingen, setPogingen] = useState(0);

  const laad = useCallback(async () => {
    if (!isCode(id)) return setFout("Deze betaling bestaat niet.");
    try {
      const b = await bekijkBetaling(id);
      setBetaling(b);
      if (b.toegangscode) onthoudCode(b.toegangscode);
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "De betaling laadt niet.");
    }
  }, [id]);

  useEffect(() => {
    laad();
  }, [laad]);

  // Wachten op de melding van Mollie: opnieuw opvragen zolang de betaling openstaat, met een grens.
  const wacht = betaling?.status === "open" && !betaling.proefmodus;
  useEffect(() => {
    if (!wacht || pogingen >= WACHT_POGINGEN) return;
    const t = window.setTimeout(async () => {
      await laad();
      setPogingen((n) => n + 1);
    }, WACHT_MS);
    return () => window.clearTimeout(t);
  }, [wacht, pogingen, laad]);

  const rondAf = async (uitkomst: "betaald" | "mislukt" | "afgebroken") => {
    if (!betaling) return;
    setBezig(true);
    setFout("");
    try {
      await rondProefbetalingAf(betaling.id, uitkomst);
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "Dat lukte niet.");
    }
    await laad();
    setBezig(false);
  };

  const wat = betaling
    ? betaling.soort === "losse_les" && betaling.les_begint_op
      ? `${betaling.omschrijving}, ${dagEnTijd(betaling.les_begint_op)}`
      : betaling.soort === "cursus" && betaling.les_begint_op
        ? `${betaling.omschrijving}, ${betaling.aantal_lessen} lessen vanaf ${dagEnTijd(betaling.les_begint_op)}`
        : betaling.omschrijving
    : "";

  return (
    <Kader titel="Betalen" proef={betaling?.proefmodus ?? false}>
      <p role="alert" className={fout ? `${kaart} m-0 font-semibold text-fout` : "sr-only"}>{fout}</p>
      {!betaling && !fout && <p className="m-0">Laden…</p>}

      {betaling?.status === "open" && (
        <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="betaal-kop">
          <div className="flex flex-col gap-1">
            <h2 id="betaal-kop" className="kop-h2">{euro(betaling.bedrag_cent)}</h2>
            <p className="m-0">{wat}</p>
            {betaling.soort !== "strippenkaart" && (
              <p className="m-0 text-gedempt">Je plek staat voor je klaar tot {tijd(betaling.verloopt_op)}.</p>
            )}
          </div>
          {betaling.proefmodus ? (
            <div className="flex flex-col gap-3 rounded-2xl border-2 border-dashed border-oudroze p-4">
              <p className="m-0 font-semibold">Proefbetaling. Kies zelf hoe de betaling afloopt.</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={bezig} onClick={() => rondAf("betaald")} className={knopPrimair}>Betaling geslaagd</button>
                <button type="button" disabled={bezig} onClick={() => rondAf("mislukt")} className={knopSecundair}>Betaling mislukt</button>
                <button type="button" disabled={bezig} onClick={() => rondAf("afgebroken")} className={knopSecundair}>Ik stop ermee</button>
              </div>
            </div>
          ) : (
            <div role="status" className="flex flex-col gap-3">
              {pogingen < WACHT_POGINGEN ? (
                <p className="m-0 font-semibold">We wachten op de bevestiging van je betaling. Dat duurt meestal een paar seconden.</p>
              ) : (
                <p className="m-0 font-semibold">
                  De bevestiging is er nog niet. Heb je al betaald, dan krijg je een mail zodra die binnen is en hoef je niets te doen.
                </p>
              )}
              {betaling.checkout_url && (
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => window.location.assign(betaling.checkout_url!)} className={knopSecundair}>
                    Verder met betalen
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {betaling?.status === "betaald" && (
        <section role="status" className={`${kaart} flex flex-col gap-4`}>
          <h2 className="kop-h2">{betaling.soort === "losse_les" ? "Je les is geboekt" : betaling.soort === "cursus" ? "Je cursus is geboekt" : "Je strippenkaart staat klaar"}</h2>
          <p className="m-0">
            {wat}. Je hebt {euro(betaling.bedrag_cent)} betaald.
          </p>
          {betaling.kortingscode && (
            <p className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-4">
              Bij de opening krijg je {euro(betaling.kortingscode.korting_cent)} korting op een volgende losse les met de code{" "}
              <strong className="font-mono text-[1.125rem] tracking-[0.15em]" data-testid="kortingscode">{betaling.kortingscode.code}</strong>.
              Je kunt hem zelf gebruiken of aan een vriend of vriendin geven. Hij geldt tot en met {datum(betaling.kortingscode.geldig_tot)} en
              staat ook in je bevestigingsmail.
            </p>
          )}
          {betaling.toegangscode ? (
            <>
              <p className="m-0 text-gedempt">
                Straks krijg je een mail met je eigen link naar Mijn lessen. In de proefomgeving staat die link hieronder.
              </p>
              <Link to={`/mijn/${betaling.toegangscode}`} className={`${knopPrimair} self-start`}>
                {betaling.soort === "strippenkaart" ? "Naar Mijn lessen om te boeken" : "Naar Mijn lessen"}
              </Link>
            </>
          ) : (
            <p className="m-0 text-gedempt">Je krijgt een mail met je eigen link naar Mijn lessen.</p>
          )}
        </section>
      )}

      {betaling && ["mislukt", "afgebroken", "verlopen"].includes(betaling.status) && (
        <section role="status" className={`${kaart} flex flex-col gap-4`}>
          <h2 className="kop-h2">
            {betaling.status === "mislukt" ? "De betaling is mislukt" : betaling.status === "afgebroken" ? "Je bent gestopt met betalen" : "De tijd om te betalen is voorbij"}
          </h2>
          <p className="m-0">
            Er is niets afgeschreven{betaling.soort !== "strippenkaart" ? " en je plek is weer vrijgegeven" : ""}. Je kunt het opnieuw proberen
            vanuit de agenda.
          </p>
          <Link to="/boeken" className={`${knopPrimair} self-start`}>Terug naar de agenda</Link>
        </section>
      )}

      {betaling?.status === "betaald_na_verlopen" && (
        <section role="status" className={`${kaart} flex flex-col gap-4`}>
          <h2 className="kop-h2">Je plek was al vrijgegeven</h2>
          <p className="m-0">
            Je betaling van {euro(betaling.bedrag_cent)} kwam binnen nadat de tijd om te betalen voorbij was, dus {wat} is niet
            geboekt. Judith neemt contact met je op om het bedrag terug te storten.
          </p>
          <Link to="/boeken" className={`${knopPrimair} self-start`}>Terug naar de agenda</Link>
        </section>
      )}
      {betaling?.status === "teruggeboekt" && (
        <section role="status" className={`${kaart} flex flex-col gap-4`}>
          <h2 className="kop-h2">Deze betaling is teruggeboekt</h2>
          <p className="m-0">
            Het bedrag van {euro(betaling.bedrag_cent)} is via je bank teruggedraaid. Heb je vragen, neem dan contact op met Judith.
          </p>
        </section>
      )}
    </Kader>
  );
};

export default Betalen;

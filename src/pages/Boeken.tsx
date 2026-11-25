import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Kader, { kaart, knopPrimair, knopSecundair } from "@/components/boeken/Kader";
import Agenda from "@/components/boeken/Agenda";
import {
  BoekFout,
  boekLosseLes,
  boekMetStrip,
  dagEnTijd,
  euro,
  haalAanbod,
  haalOverzicht,
  koopKaart,
  onthoudCode,
  onthoudenCode,
  type Aanbod,
  type Kaartsoort,
  type Lesmoment,
  type Overzicht,
} from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";

type Keuze = { soort: "les"; les: Lesmoment } | { soort: "kaart"; kaart: Kaartsoort };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Naam en e-mailadres vragen, daarna door naar het betaalscherm. */
const Afrekenen = ({ keuze, onSluit }: { keuze: Keuze; onSluit: () => void }) => {
  const navigeer = useNavigate();
  const [voornaam, setVoornaam] = useState("");
  const [email, setEmail] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    const naam = voornaam.trim();
    const adres = email.trim().toLowerCase();
    if (!naam) return setFout("Vul je voornaam in.");
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    setBezig(true);
    setFout("");
    try {
      const { betaling_id } =
        keuze.soort === "les" ? await boekLosseLes(keuze.les.id, naam, adres) : await koopKaart(keuze.kaart.id, naam, adres);
      navigeer(`/boeken/betalen/${betaling_id}`);
    } catch (err) {
      setBezig(false);
      setFout(err instanceof BoekFout ? err.message : "Er ging iets mis. Probeer het zo nog een keer.");
    }
  };

  return (
    <form onSubmit={verstuur} noValidate className={`${kaart} flex flex-col gap-4 border-2 border-magenta`} aria-labelledby="afrekenen-kop">
      <h2 id="afrekenen-kop" className="kop-h2">
        {keuze.soort === "les" ? "Les boeken" : "Strippenkaart kopen"}
      </h2>
      <p className="m-0">
        {keuze.soort === "les" ? (
          <>
            <strong>{keuze.les.les}</strong>, {dagEnTijd(keuze.les.begint_op)}. Je betaalt {euro(keuze.les.prijs_cent)}.
          </>
        ) : (
          <>
            <strong>{keuze.kaart.naam}</strong> voor {euro(keuze.kaart.prijs_cent)}. De kaart is {keuze.kaart.geldig_maanden} maanden
            geldig vanaf vandaag en staat op jouw naam.
          </>
        )}
      </p>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="boek-naam" className="font-bold">Voornaam</label>
        <input id="boek-naam" autoComplete="given-name" maxLength={60} value={voornaam} onChange={(e) => setVoornaam(e.target.value)} className="invoer" />
      </div>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="boek-mail" className="font-bold">E-mailadres</label>
        <input id="boek-mail" type="email" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className="invoer" />
        <span className="text-[0.9375rem] text-gedempt">Op dit adres staan straks je lessen en je strippen.</span>
      </div>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={bezig} className={knopPrimair}>{bezig ? "Even geduld…" : "Naar betalen"}</button>
        <button type="button" onClick={onSluit} className={knopSecundair}>Terug</button>
      </div>
    </form>
  );
};

const Boeken = () => {
  useNoindex("Lessen boeken – Naald&Raad");
  const [aanbod, setAanbod] = useState<Aanbod | null>(null);
  const [mijn, setMijn] = useState<Overzicht | null>(null);
  const [code] = useState(() => onthoudenCode());
  const [keuze, setKeuze] = useState<Keuze | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState("");

  const laad = useCallback(async () => {
    try {
      setAanbod(await haalAanbod());
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "De agenda laadt niet.");
    }
    if (code) {
      try {
        setMijn(await haalOverzicht(code));
      } catch (err) {
        // Een link die niet meer klopt vergeten we; de agenda werkt gewoon door.
        if (err instanceof BoekFout && err.code === "onbekende_code") onthoudCode(null);
      }
    }
  }, [code]);

  useEffect(() => {
    laad();
  }, [laad]);

  const strippen = (mijn?.kaarten ?? []).filter((k) => !k.verlopen).reduce((som, k) => som + k.saldo, 0);
  const geboekt = new Set((mijn?.boekingen ?? []).filter((b) => b.status === "geboekt").map((b) => b.lesmoment_id));

  const metStrip = async (les: Lesmoment) => {
    if (!code) return;
    setBezig(les.id);
    setFout("");
    setMelding("");
    try {
      await boekMetStrip(code, les.id);
      setMelding(`Je staat erbij voor ${les.les}, ${dagEnTijd(les.begint_op)}. Er is één strip van je kaart gegaan.`);
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "Boeken lukte niet.");
    }
    setBezig("");
    laad();
  };

  const kies = (k: Keuze) => {
    setKeuze(k);
    setFout("");
    setMelding("");
    window.scrollTo({ top: 0 });
  };

  return (
    <Kader titel="Lessen boeken" proef={aanbod?.proefmodus ?? false}>
      {keuze && <Afrekenen keuze={keuze} onSluit={() => setKeuze(null)} />}

      {mijn && !keuze && (
        <p className={`${kaart} m-0`}>
          Hoi {mijn.voornaam}, je hebt{" "}
          <strong>{strippen === 1 ? "nog 1 strip" : strippen === 0 ? "geen strippen" : `nog ${strippen} strippen`}</strong>.
        </p>
      )}

      <p role="alert" className={fout ? `${kaart} m-0 font-semibold text-fout` : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? `${kaart} m-0 font-semibold text-aubergine` : "sr-only"}>{melding}</p>

      {!keuze && (
        <>
          <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="agenda-kop">
            <div className="flex flex-col gap-1">
              <h2 id="agenda-kop" className="kop-h2">Agenda</h2>
              <p className="m-0 text-gedempt">
                Kies een les. Afzeggen of verzetten kan kosteloos tot {aanbod?.afzegtermijn_uren ?? 24} uur voor de les begint.
              </p>
            </div>
            {!aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
            {aanbod && (
              <Agenda
                lessen={aanbod.agenda.filter((l) => l.status === "gepland")}
                actie={(les) => {
                  if (geboekt.has(les.id)) return <span className="font-semibold text-magenta">Je staat erbij</span>;
                  if (les.vrij === 0) return null;
                  return (
                    <>
                      {mijn && les.strip_geldig && strippen > 0 && (
                        <button type="button" disabled={bezig === les.id} onClick={() => metStrip(les)} className={knopPrimair}>
                          {bezig === les.id ? "Even geduld…" : "Boek met strip"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => kies({ soort: "les", les })}
                        className={mijn && les.strip_geldig && strippen > 0 ? knopSecundair : knopPrimair}
                      >
                        Losse les
                      </button>
                    </>
                  );
                }}
              />
            )}
          </section>

          {aanbod && aanbod.kaarten.length > 0 && (
            <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="kaarten-kop">
              <div className="flex flex-col gap-1">
                <h2 id="kaarten-kop" className="kop-h2">Strippenkaarten</h2>
                <p className="m-0 text-gedempt">
                  Met een strippenkaart boek je voordeliger en kies je per keer je les. De kaart is persoonlijk en niet geldig voor de
                  Kids Studio.
                </p>
              </div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {aanbod.kaarten.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-roze bg-creme p-4">
                    <div className="flex flex-col">
                      <span className="font-bold">{k.naam}</span>
                      <span className="text-gedempt">
                        {euro(k.prijs_cent)} · {euro(Math.round(k.prijs_cent / k.strippen))} per les · {k.geldig_maanden} maanden geldig
                      </span>
                    </div>
                    <button type="button" onClick={() => kies({ soort: "kaart", kaart: k })} className={knopSecundair}>Kopen</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </Kader>
  );
};

export default Boeken;

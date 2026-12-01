import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import { supabase } from "@/integrations/supabase/client";
import {
  ALGEMENE_FOUT, POSTCODE_RE, TELEFOON_RE, kaart, knopSecundair, linkKnop, useSessie, type Kind, type Profiel,
} from "@/lib/account";
import { boek, datum, tijdvak, BoekFout } from "@/lib/boekmodule";
import { haalDoel } from "@/lib/doel";

type EigenBoeking = {
  id: string;
  status: "vastgehouden" | "bevestigd" | "afgezegd" | "vervallen";
  vastgehouden_tot: string | null;
  kind_id: string | null;
  lesmomenten: { id: string; begint_op: string; lessoorten: { naam: string; duur_minuten: number } };
  kinderen: { voornaam: string } | null;
};

// ---------------------------------------------------------------------------------------------
const Gegevens = ({ profiel, onOpgeslagen }: { profiel: Profiel; onOpgeslagen: (p: Profiel) => void }) => {
  const [v, setV] = useState({
    voornaam: profiel.voornaam, achternaam: profiel.achternaam, telefoon: profiel.telefoon,
    straat_huisnummer: profiel.straat_huisnummer ?? "", postcode: profiel.postcode ?? "", woonplaats: profiel.woonplaats ?? "",
  });
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [status, setStatus] = useState("");
  const zet = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    const n = Object.fromEntries(Object.entries(v).map(([k, w]) => [k, w.trim()])) as typeof v;
    if (!n.voornaam || !n.achternaam) return setFout("Vul je voor- en achternaam in.");
    if (!TELEFOON_RE.test(n.telefoon)) return setFout("Vul een telefoonnummer in, bijvoorbeeld 06 1234 5678.");
    if (n.postcode && !POSTCODE_RE.test(n.postcode)) return setFout("Vul de postcode in als 1234 AB.");
    setBezig(true);
    setFout("");
    setStatus("");
    const wijziging = {
      ...n,
      straat_huisnummer: n.straat_huisnummer || null,
      postcode: n.postcode ? n.postcode.toUpperCase() : null,
      woonplaats: n.woonplaats || null,
    };
    const { data, error } = await supabase.from("profielen").update(wijziging).eq("id", profiel.id).select().single();
    setBezig(false);
    if (error || !data) return setFout(ALGEMENE_FOUT);
    onOpgeslagen(data as Profiel);
    setStatus("Je gegevens zijn opgeslagen.");
  };

  return (
    <form onSubmit={opslaan} noValidate className={`${kaart} flex flex-col gap-4`}>
      <h2 className="kop-h2">Mijn gegevens</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Veld id="g-voornaam" label="Voornaam"><input id="g-voornaam" autoComplete="given-name" value={v.voornaam} onChange={zet("voornaam")} className="invoer" maxLength={60} /></Veld>
        <Veld id="g-achternaam" label="Achternaam"><input id="g-achternaam" autoComplete="family-name" value={v.achternaam} onChange={zet("achternaam")} className="invoer" maxLength={80} /></Veld>
      </div>
      <Veld id="g-telefoon" label="Telefoonnummer"><input id="g-telefoon" type="tel" autoComplete="tel" value={v.telefoon} onChange={zet("telefoon")} className="invoer" /></Veld>
      <Veld id="g-straat" label="Straat en huisnummer (niet verplicht)"><input id="g-straat" autoComplete="street-address" value={v.straat_huisnummer} onChange={zet("straat_huisnummer")} className="invoer" maxLength={120} /></Veld>
      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Veld id="g-postcode" label="Postcode"><input id="g-postcode" autoComplete="postal-code" value={v.postcode} onChange={zet("postcode")} className="invoer" maxLength={7} /></Veld>
        <Veld id="g-woonplaats" label="Woonplaats"><input id="g-woonplaats" autoComplete="address-level2" value={v.woonplaats} onChange={zet("woonplaats")} className="invoer" maxLength={80} /></Veld>
      </div>
      <Melding fout={fout} status={status} />
      <button type="submit" disabled={bezig} className={`${knopSecundair} self-start disabled:opacity-70`}>{bezig ? "Even geduld…" : "Gegevens opslaan"}</button>
    </form>
  );
};

// ---------------------------------------------------------------------------------------------
const Kinderen = ({ kinderen, onWijzig }: { kinderen: Kind[]; onWijzig: () => void }) => {
  const [naam, setNaam] = useState("");
  const [fout, setFout] = useState("");
  const [status, setStatus] = useState("");

  const voegToe = async (e: FormEvent) => {
    e.preventDefault();
    const voornaam = naam.trim();
    if (!voornaam || voornaam.length > 40) return setFout("Vul de voornaam van je kind in.");
    setFout("");
    const { error } = await supabase.from("kinderen").insert({ voornaam });
    if (error) return setFout(error.code === "23514" ? "Je kunt maximaal 8 kinderen toevoegen." : ALGEMENE_FOUT);
    setNaam("");
    setStatus(`${voornaam} is toegevoegd.`);
    onWijzig();
  };

  const verwijder = async (k: Kind) => {
    if (!window.confirm(`${k.voornaam} verwijderen? Aanmeldingen van ${k.voornaam} vervallen dan ook.`)) return;
    const { error } = await supabase.from("kinderen").delete().eq("id", k.id);
    if (error) return setFout(ALGEMENE_FOUT);
    setStatus(`${k.voornaam} is verwijderd.`);
    onWijzig();
  };

  return (
    <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-kinderen">
      <h2 id="kop-kinderen" className="kop-h2">Mijn kinderen</h2>
      <p className="m-0 text-gedempt">Van je kinderen bewaren we alleen de voornaam.</p>
      {kinderen.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {kinderen.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-roze px-4 py-2">
              <span className="font-semibold">{k.voornaam}</span>
              <button type="button" onClick={() => verwijder(k)} className={linkKnop}>Verwijderen</button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={voegToe} noValidate className="flex flex-wrap items-end gap-3">
        <Veld id="k-naam" label="Voornaam van je kind">
          <input id="k-naam" value={naam} onChange={(e) => setNaam(e.target.value)} className="invoer" maxLength={40} autoComplete="off" />
        </Veld>
        <button type="submit" className={knopSecundair}>Kind toevoegen</button>
      </form>
      <Melding fout={fout} status={status} />
    </section>
  );
};

// ---------------------------------------------------------------------------------------------
const Aanmeldingen = ({ boekingen, onWijzig }: { boekingen: EigenBoeking[]; onWijzig: () => void }) => {
  const [fout, setFout] = useState("");
  const [status, setStatus] = useState("");
  const nu = Date.now();
  const actief = boekingen.filter((b) =>
    new Date(b.lesmomenten.begint_op).getTime() > nu &&
    (b.status === "bevestigd" || (b.status === "vastgehouden" && b.vastgehouden_tot && new Date(b.vastgehouden_tot).getTime() > nu)));

  const zegAf = async (b: EigenBoeking) => {
    const wie = b.kinderen?.voornaam ?? "jou";
    if (!window.confirm(`Aanmelding van ${wie} voor ${datum(b.lesmomenten.begint_op)} afzeggen?`)) return;
    setFout("");
    try {
      await boek("afzeggen", b.lesmomenten.id, b.kind_id ? [b.kind_id] : undefined);
      setStatus(`De aanmelding van ${wie} is afgezegd.`);
      onWijzig();
    } catch (e) {
      setFout(e instanceof BoekFout ? e.message : ALGEMENE_FOUT);
    }
  };

  return (
    <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-aanmeldingen">
      <h2 id="kop-aanmeldingen" className="kop-h2">Mijn aanmeldingen</h2>
      {actief.length === 0 ? (
        <p className="m-0 text-gedempt">Je hebt nog geen aanmeldingen. <Link to="/#lessen" reloadDocument>Bekijk de lessen</Link>.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {actief.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-roze px-4 py-3">
              <div className="flex flex-col">
                <span className="font-semibold">{b.lesmomenten.lessoorten.naam}{b.kinderen ? ` · ${b.kinderen.voornaam}` : ""}</span>
                <span className="text-gedempt">
                  {datum(b.lesmomenten.begint_op)}, {tijdvak(b.lesmomenten.begint_op, b.lesmomenten.lessoorten.duur_minuten)}
                </span>
                {b.status === "vastgehouden" && (
                  <Link to={`/boeken/${b.lesmomenten.id}`} className="font-semibold">Nog niet bevestigd, rond je aanmelding af</Link>
                )}
              </div>
              {b.status === "bevestigd" && <button type="button" onClick={() => zegAf(b)} className={linkKnop}>Afzeggen</button>}
            </li>
          ))}
        </ul>
      )}
      <Melding fout={fout} status={status} />
    </section>
  );
};

// ---------------------------------------------------------------------------------------------
const Account = () => {
  const sessie = useSessie();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [profiel, setProfiel] = useState<Profiel | null | undefined>(undefined);
  const [kinderen, setKinderen] = useState<Kind[]>([]);
  const [boekingen, setBoekingen] = useState<EigenBoeking[]>([]);
  const [fout, setFout] = useState("");

  useEffect(() => {
    if (sessie === null) navigate("/inloggen?na=/account", { replace: true });
    if (sessie) {
      // Na het bevestigen van het e-mailadres terug naar de les waarvoor iemand zich wilde aanmelden.
      const doel = haalDoel();
      if (doel && doel !== "/account") navigate(doel, { replace: true });
    }
  }, [sessie, navigate]);

  const laad = useCallback(async () => {
    if (!sessie) return;
    const [p, k, b] = await Promise.all([
      supabase.from("profielen").select("id, voornaam, achternaam, telefoon, straat_huisnummer, postcode, woonplaats").eq("id", sessie.user.id).maybeSingle(),
      supabase.from("kinderen").select("id, voornaam").eq("ouder_id", sessie.user.id).order("aangemaakt_op"),
      supabase.from("boekingen")
        .select("id, status, vastgehouden_tot, kind_id, lesmomenten(id, begint_op, lessoorten(naam, duur_minuten)), kinderen(voornaam)")
        .eq("ouder_id", sessie.user.id).in("status", ["vastgehouden", "bevestigd"]),
    ]);
    if (p.error || k.error || b.error) return setFout(ALGEMENE_FOUT);
    setProfiel((p.data as Profiel) ?? null);
    setKinderen((k.data as Kind[]) ?? []);
    setBoekingen(((b.data as unknown as EigenBoeking[]) ?? []).sort((x, y) => x.lesmomenten.begint_op.localeCompare(y.lesmomenten.begint_op)));
  }, [sessie]);

  useEffect(() => {
    laad();
  }, [laad]);

  const uitloggen = async () => {
    await supabase.auth.signOut();
    navigate("/", { replace: true });
  };

  if (!sessie || profiel === undefined) return <Kader titel="Mijn account"><p className="m-0">{fout || "Laden…"}</p></Kader>;

  return (
    <Kader titel="Mijn account">
      {params.get("wachtwoord") && <p role="status" className="m-0 font-semibold text-aubergine">Je nieuwe wachtwoord is opgeslagen.</p>}
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      {profiel === null ? (
        <div className={`${kaart} flex flex-col gap-3`}>
          <p className="m-0">Bij dit account horen geen ouder- of cursistgegevens. Ben je beheerder? Ga dan naar het <Link to="/beheer">beheer</Link>.</p>
        </div>
      ) : (
        <>
          <p className="m-0 text-lg">Hallo {profiel.voornaam}.</p>
          <Aanmeldingen boekingen={boekingen} onWijzig={laad} />
          <Kinderen kinderen={kinderen} onWijzig={laad} />
          <Gegevens profiel={profiel} onOpgeslagen={setProfiel} />
        </>
      )}
      <div className="flex flex-wrap gap-3">
        <Link to="/wachtwoord-nieuw" className={knopSecundair}>Wachtwoord wijzigen</Link>
        <button type="button" onClick={uitloggen} className={knopSecundair}>Uitloggen</button>
      </div>
    </Kader>
  );
};

export default Account;

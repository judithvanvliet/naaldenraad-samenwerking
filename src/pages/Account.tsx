import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Agenda from "@/components/boeken/Agenda";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import { supabase } from "@/integrations/supabase/client";
import {
  ALGEMENE_FOUT, POSTCODE_RE, TELEFOON_RE, kaart, knopSecundair, linkKnop, useSessie, type Kind, type Profiel,
} from "@/lib/account";
import { haalDoel } from "@/lib/doel";
import {
  BoekFout, agendaItems, dagEnTijd, haalAanbod, haalEnKoppelAccount, haalFacturen, haalKinderaanmeldingen, onthoudCode, zegKinderaanmeldingAf,
  type Aanbod, type AccountOverzicht, type Factuur, type Kinderaanmelding,
} from "@/lib/boeken";
import { FacturenBlok, MijnLessenBlok } from "@/components/account/LessenEnFacturen";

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
    if (!window.confirm(`${k.voornaam} verwijderen? Staat ${k.voornaam} aangemeld voor een workshop, dan meld je die ook af.`)) return;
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
const Aanmeldingen = ({ token, lijst, onWijzig }: { token: string; lijst: Kinderaanmelding[]; onWijzig: () => void }) => {
  const [bezig, setBezig] = useState("");
  const [fout, setFout] = useState("");
  const [status, setStatus] = useState("");
  const komend = lijst.filter((a) => new Date(a.begint_op).getTime() > Date.now());

  const zegAf = async (a: Kinderaanmelding) => {
    if (!window.confirm(`${a.kind} afmelden voor ${a.les} op ${dagEnTijd(a.begint_op)}?`)) return;
    setBezig(a.boeking_id);
    setFout("");
    setStatus("");
    try {
      await zegKinderaanmeldingAf(token, a.boeking_id);
      setStatus(`${a.kind} is afgemeld. De plek is weer vrij voor een ander.`);
      onWijzig();
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : ALGEMENE_FOUT);
    }
    setBezig("");
  };

  return (
    <section className={`${kaart} flex flex-col gap-3`} aria-labelledby="kop-aanmeldingen">
      <h2 id="kop-aanmeldingen" className="kop-h2">Aanmeldingen van je kinderen</h2>
      {komend.length === 0 ? (
        <p className="m-0 text-gedempt">Je hebt nog geen kind aangemeld voor een workshop.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {komend.map((a) => (
            <li key={a.boeking_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-roze px-4 py-2">
              <span>
                <strong>{a.kind}</strong> · {a.les}, {dagEnTijd(a.begint_op)}
                {a.les_status === "afgezegd" && <span className="font-semibold text-fout"> · deze workshop gaat niet door</span>}
              </span>
              {a.les_status !== "afgezegd" && (
                <button type="button" disabled={bezig === a.boeking_id} onClick={() => zegAf(a)} className={linkKnop}>
                  {bezig === a.boeking_id ? "Even geduld…" : "Afmelden"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <Melding fout={fout} status={status} />
    </section>
  );
};

// ---------------------------------------------------------------------------------------------
/** Dezelfde agenda als op de boekpagina, ingeklapt. Boeken gaat op de boekpagina, die meteen op de gekozen les opent. */
const AgendaBlok = ({ geboekt }: { geboekt: string[] }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [aanbod, setAanbod] = useState<Aanbod | null>(null);
  const [fout, setFout] = useState("");
  const wissel = async () => {
    setOpen(!open);
    if (open || aanbod) return;
    setFout("");
    try {
      setAanbod(await haalAanbod());
    } catch (err) {
      setFout(err instanceof BoekFout ? err.message : "De agenda laadt niet.");
    }
  };
  const naarCursus = (id: string) => navigate(`/boeken?deel=cursus&cursus=${id}`);
  return (
    <section className={`${kaart} flex flex-col gap-4`} aria-labelledby="kop-agenda">
      <h2 id="kop-agenda" className="kop-h2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="account-agenda"
          onClick={wissel}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left text-magenta"
          style={{ font: "inherit" }}
        >
          Agenda
          <span aria-hidden="true" className={`text-2xl text-aubergine transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
        </button>
      </h2>
      {!open && <p className="m-0 text-gedempt">Klap open om alle lessen en cursussen te zien.</p>}
      <div id="account-agenda" hidden={!open}>
        {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
        {open && !aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
        {open && aanbod && (
          <Agenda
            items={agendaItems(aanbod)}
            onCursus={(item) => naarCursus(item.cursus.id)}
            actie={(item) =>
              item.soort === "cursus" ? (
                <button type="button" onClick={() => naarCursus(item.cursus.id)} className={knopSecundair}>Bekijk de cursus</button>
              ) : geboekt.includes(item.id) ? (
                <span className="font-semibold text-magenta">Je staat erbij</span>
              ) : item.vrij === 0 ? null : (
                <Link to={`/boeken?les=${item.id}`} className={knopSecundair}>Naar deze les</Link>
              )
            }
          />
        )}
      </div>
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
  const [aanmeldingen, setAanmeldingen] = useState<Kinderaanmelding[]>([]);
  const [overzicht, setOverzicht] = useState<AccountOverzicht | null>(null);
  const [facturen, setFacturen] = useState<Factuur[]>([]);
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
    const [p, k] = await Promise.all([
      supabase.from("profielen").select("id, voornaam, achternaam, telefoon, straat_huisnummer, postcode, woonplaats").eq("id", sessie.user.id).maybeSingle(),
      supabase.from("kinderen").select("id, voornaam").eq("ouder_id", sessie.user.id).order("aangemaakt_op"),
    ]);
    if (p.error || k.error) return setFout(ALGEMENE_FOUT);
    setProfiel((p.data as Profiel) ?? null);
    setKinderen((k.data as Kind[]) ?? []);
    if (p.data) {
      try {
        setAanmeldingen(await haalKinderaanmeldingen(sessie.access_token));
      } catch {
        /* zonder overzicht werkt de rest van de pagina gewoon */
      }
      // Lessen, kaarten en facturen die op het e-mailadres van dit account staan.
      try {
        // Koppelt het account aan de klant als de link uit de mail op dit apparaat is geopend.
        const o = await haalEnKoppelAccount(sessie.access_token);
        setOverzicht(o);
        setFacturen(await haalFacturen(sessie.access_token));
      } catch {
        /* bijvoorbeeld een account dat nog niet bevestigd is: dan blijven deze blokken weg */
      }
    }
  }, [sessie]);

  useEffect(() => {
    laad();
  }, [laad]);

  const uitloggen = async () => {
    await supabase.auth.signOut();
    onthoudCode(null); // op een gedeeld apparaat blijft de link naar Mijn lessen niet achter
    navigate("/", { replace: true });
  };

  if (!sessie || profiel === undefined) return <Kader titel="Mijn account"><p className="m-0">{fout || "Laden…"}</p></Kader>;

  return (
    <Kader titel="Mijn account" breed>
      {params.get("wachtwoord") && <p role="status" className="m-0 font-semibold text-aubergine">Je nieuwe wachtwoord is opgeslagen.</p>}
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      {profiel === null ? (
        <div className={`${kaart} flex flex-col gap-3`}>
          <p className="m-0">Bij dit account horen geen ouder- of cursistgegevens. Ben je beheerder? Ga dan naar het <Link to="/beheer">beheer</Link>.</p>
        </div>
      ) : (
        <>
          <p className="m-0 text-lg">Hallo {profiel.voornaam}.</p>
          <AgendaBlok geboekt={(overzicht && "boekingen" in overzicht ? overzicht.boekingen : []).filter((b) => b.status === "geboekt").map((b) => b.lesmoment_id)} />
          {/* Op een groot scherm twee kolommen: lessen en betalingen links, kinderen en gegevens rechts. */}
          <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
          {overzicht ? (
            <MijnLessenBlok overzicht={overzicht} />
          ) : (
            <section className={`${kaart} flex flex-col gap-3`} aria-labelledby="kop-lessen">
              <h2 id="kop-lessen" className="kop-h2">Lessen boeken</h2>
              <p className="m-0">
                Een les of strippenkaart boek je via de agenda. Na het betalen krijg je een mail met je eigen link naar Mijn lessen.
                Voor een gratis workshop meld je je kind aan in de agenda, met dit account.
              </p>
              <Link to="/boeken" className={`${knopSecundair} self-start`}>Naar de agenda</Link>
            </section>
          )}
          {overzicht && <FacturenBlok facturen={facturen} />}
          <Aanmeldingen token={sessie.access_token} lijst={aanmeldingen} onWijzig={laad} />
          </div>
          <div className="flex min-w-0 flex-col gap-6">
          <Kinderen kinderen={kinderen} onWijzig={laad} />
          <Gegevens profiel={profiel} onOpgeslagen={setProfiel} />
          </div>
          </div>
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

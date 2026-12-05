import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useNoindex } from "@/lib/noindex";
import LesblokkenBeheer from "@/components/beheer/LesblokkenBeheer";
import FotosBeheer from "@/components/beheer/FotosBeheer";
import Rooster from "@/components/beheer/Rooster";
import Aanmeldingen, { type Aanmelding } from "@/components/beheer/Aanmeldingen";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/config";

type Status = "laden" | "uit" | "geenToegang" | "beheerder";

const ALGEMENE_FOUT ="Er ging iets mis. Probeer het later opnieuw.";
const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_WACHTWOORD = 12;
const linkKnop = "cursor-pointer self-start border-0 bg-transparent p-0 font-semibold text-aubergine underline min-h-[44px]";

const Inlogscherm = () => {
  const [metLink, setMetLink] = useState(false);
  const [email, setEmail] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [bezig, setBezig] = useState(false);
  const [verstuurd, setVerstuurd] = useState(false);
  const [fout, setFout] = useState("");
  // Spamcontrole: Supabase-auth weigert inloggen zonder token zodra de captcha in het project aanstaat.
  const [token, setToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);
  const wachtOpToken = () => (TURNSTILE_SITE_KEY && !token ? (setFout("Even geduld, de controle tegen spam is nog bezig."), true) : false);

  const wissel = () => {
    setMetLink((m) => !m);
    setFout("");
  };

  const logIn = async (e: FormEvent) => {
    e.preventDefault();
    const adres = email.trim().toLowerCase();
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    if (!wachtwoord) return setFout("Vul je wachtwoord in.");
    if (wachtOpToken()) return;
    setBezig(true);
    setFout("");
    const { error } = await supabase.auth.signInWithPassword({ email: adres, password: wachtwoord, options: { captchaToken: token ?? undefined } });
    setBezig(false);
    turnstile.current?.reset();
    if (!error) return; // onAuthStateChange in Beheer neemt het over
    if (error.status === 429) return setFout("Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.");
    setFout("E-mailadres of wachtwoord klopt niet. Nog geen wachtwoord? Log in met een inloglink en stel er een in.");
  };

  const vraagLink = async (e: FormEvent) => {
    e.preventDefault();
    const adres = email.trim().toLowerCase();
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    if (wachtOpToken()) return;
    setBezig(true);
    setFout("");
    const { error } = await supabase.auth.signInWithOtp({
      email: adres,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/beheer`, captchaToken: token ?? undefined },
    });
    setBezig(false);
    turnstile.current?.reset();
    // Bij een onbekend adres geeft Supabase een fout; we tonen dezelfde melding, zodat niet te zien is wie toegang heeft.
    if (error && error.status === 429) return setFout("Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.");
    setVerstuurd(true);
  };

  if (verstuurd) {
    return (
      <div role="status" className={kaart}>
        <h2 className="kop-h2 mb-3">Kijk in je mailbox</h2>
        <p className="m-0">Als dit adres toegang heeft, staat er nu een inloglink in je mailbox. Open de link op dit apparaat.</p>
      </div>
    );
  }

  return (
    <form onSubmit={metLink ? vraagLink : logIn} noValidate className={`${kaart} flex flex-col gap-4`}>
      <h2 className="kop-h2">Inloggen</h2>
      <p className="m-0 text-gedempt">
        {metLink ? "Je krijgt een inloglink per e-mail." : "Log in met je e-mailadres en wachtwoord."}
      </p>
      {import.meta.env.VITE_PROEF === "true" && (
        <div className="flex flex-col gap-2 rounded-xl bg-creme p-3">
          <p className="m-0">Proefversie: je hoeft hier niets in te vullen. Met deze knop zie je het beheer zoals Judith het krijgt.</p>
          <button
            type="button"
            onClick={() => import("@/proef/client").then(({ logInAlsBeheer }) => logInAlsBeheer())}
            className="knop-primair cursor-pointer self-start border-0"
          >
            Proefversie: log in als Judith
          </button>
        </div>
      )}
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="beheer-mail" className="font-bold">E-mailadres</label>
        <input id="beheer-mail" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="invoer" />
      </div>
      {!metLink && (
        <div className="flex flex-col gap-[0.35rem]">
          <label htmlFor="beheer-wachtwoord" className="font-bold">Wachtwoord</label>
          <input
            id="beheer-wachtwoord"
            type="password"
            autoComplete="current-password"
            value={wachtwoord}
            onChange={(e) => setWachtwoord(e.target.value)}
            className="invoer"
          />
        </div>
      )}
      {TURNSTILE_SITE_KEY && (
        <Turnstile ref={turnstile} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setFout("De controle tegen spam lukte niet. Ververs de pagina.")} />
      )}
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
        {bezig ? "Even geduld…" : metLink ? "Stuur inloglink" : "Inloggen"}
      </button>
      <button type="button" onClick={wissel} className={linkKnop}>
        {metLink ? "Inloggen met wachtwoord" : "Wachtwoord vergeten of nog geen wachtwoord? Stuur me een inloglink"}
      </button>
    </form>
  );
};

/** Wachtwoord instellen of wijzigen voor wie al is ingelogd (bijvoorbeeld via een inloglink). */
const WachtwoordInstellen = () => {
  const [open, setOpen] = useState(false);
  const [nieuw, setNieuw] = useState("");
  const [herhaal, setHerhaal] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [klaar, setKlaar] = useState(false);

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (nieuw.length < MIN_WACHTWOORD) return setFout(`Kies een wachtwoord van minstens ${MIN_WACHTWOORD} tekens.`);
    if (nieuw !== herhaal) return setFout("De twee wachtwoorden zijn niet gelijk.");
    setBezig(true);
    setFout("");
    const { error } = await supabase.auth.updateUser({ password: nieuw });
    setBezig(false);
    if (error) {
      if (error.status === 429) return setFout("Te veel pogingen. Wacht een paar minuten en probeer het opnieuw.");
      return setFout("Opslaan lukte niet. Log opnieuw in met een inloglink en probeer het nog eens.");
    }
    setNieuw("");
    setHerhaal("");
    setKlaar(true);
    setOpen(false);
  };

  if (!open) {
    return (
      <div className={`${kaart} flex flex-col gap-3`}>
        <h2 className="kop-h2">Wachtwoord</h2>
        {klaar && <p role="status" className="m-0 font-semibold text-aubergine">Je wachtwoord is opgeslagen. Voortaan kun je daarmee inloggen.</p>}
        <button type="button" onClick={() => { setOpen(true); setKlaar(false); }} className={`${knopSecundair} self-start`}>
          Wachtwoord instellen of wijzigen
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={opslaan} noValidate className={`${kaart} flex flex-col gap-4`}>
      <h2 className="kop-h2">Wachtwoord instellen</h2>
      <p className="m-0 text-gedempt">Minstens {MIN_WACHTWOORD} tekens. Een zin van een paar woorden werkt goed en is makkelijk te onthouden.</p>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="nieuw-wachtwoord" className="font-bold">Nieuw wachtwoord</label>
        <input id="nieuw-wachtwoord" type="password" autoComplete="new-password" value={nieuw} onChange={(e) => setNieuw(e.target.value)} className="invoer" />
      </div>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="herhaal-wachtwoord" className="font-bold">Herhaal wachtwoord</label>
        <input id="herhaal-wachtwoord" type="password" autoComplete="new-password" value={herhaal} onChange={(e) => setHerhaal(e.target.value)} className="invoer" />
      </div>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Even geduld…" : "Opslaan"}
        </button>
        <button type="button" onClick={() => { setOpen(false); setFout(""); }} className={knopSecundair}>Annuleren</button>
      </div>
    </form>
  );
};

const Overzicht = ({ onUitloggen }: { onUitloggen: () => void }) => {
  const [rijen, setRijen] = useState<Aanmelding[] | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");

  const laad = useCallback(async () => {
    const { data, error } = await supabase
      .from("aanmeldingen")
      .select("id, voornaam, email, interesses, aangemeld_op")
      .order("aangemeld_op", { ascending: false });
    if (error) {
      setFout(ALGEMENE_FOUT);
      return;
    }
    setRijen(data ?? []);
  }, []);

  useEffect(() => {
    laad();
  }, [laad]);

  const verwijder = async (r: Aanmelding) => {
    if (!window.confirm(`Aanmelding van ${r.voornaam} (${r.email}) definitief verwijderen?`)) return;
    setMelding("");
    const { data, error } = await supabase.from("aanmeldingen").delete().eq("id", r.id).select("id");
    if (error || !data?.length) {
      setFout(ALGEMENE_FOUT);
      return;
    }
    setRijen((huidig) => (huidig ?? []).filter((x) => x.id !== r.id));
    setMelding(`Aanmelding van ${r.voornaam} is verwijderd.`);
  };

  return (
    <div className={`${kaart} flex flex-col gap-5`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="kop-h2">Aanmeldingen</h2>
        <button type="button" onClick={onUitloggen} className={knopSecundair}>Uitloggen</button>
      </div>

      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>

      {rijen === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}

      {rijen !== null && <Aanmeldingen rijen={rijen} onVerwijder={verwijder} />}
    </div>
  );
};

const Beheer = () => {
  useNoindex("Beheer – Naald&Raad");
  const [sessie, setSessie] = useState<Session | null>(null);
  const [status, setStatus] = useState<Status>("laden");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessie(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSessie(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let actief = true;
    if (!sessie) {
      setStatus("uit");
      return;
    }
    setStatus("laden");
    supabase.rpc("ben_ik_beheerder").then(({ data, error }) => {
      if (!actief) return;
      setStatus(!error && data === true ? "beheerder" : "geenToegang");
    });
    return () => {
      actief = false;
    };
  }, [sessie]);

  const uitloggen = async () => {
    await supabase.auth.signOut();
    setSessie(null);
  };

  return (
    <div className="min-h-screen bg-roze px-4 py-10 sm:px-6">
      <main className="mx-auto flex max-w-[760px] flex-col gap-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 font-kop text-3xl font-medium text-magenta">Naald&amp;Raad · beheer</h1>
          <Link to="/" reloadDocument className="inline-flex min-h-[44px] items-center font-semibold">Naar de site</Link>
        </div>
        {status === "laden" && <p className="m-0">Laden…</p>}
        {status === "uit" && <Inlogscherm />}
        {status === "geenToegang" && (
          <div role="alert" className={`${kaart} flex flex-col gap-4`}>
            <h2 className="kop-h2">Geen toegang</h2>
            <p className="m-0">Met dit account kun je het beheer niet gebruiken. Denk je dat dit niet klopt?{" "}
              {/* De proefversie staat op de samenwerkingspagina, waar geen e-mailadressen in de bestanden mogen. */}
              {import.meta.env.VITE_PROEF === "true" ? "Log dan in als Judith met de knop op het inlogscherm." : "Mail naar info@naaldenraad.nl."}</p>
            <button type="button" onClick={uitloggen} className={`${knopSecundair} self-start`}>Uitloggen</button>
          </div>
        )}
        {status === "beheerder" && (
          <>
            <Rooster />
            <LesblokkenBeheer />
            <FotosBeheer />
            <Overzicht onUitloggen={uitloggen} />
            <WachtwoordInstellen />
          </>
        )}
      </main>
    </div>
  );
};

export default Beheer;

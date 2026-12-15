import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Blok, { useOpenBlokken } from "@/components/beheer/Blok";
import { dag, tijd } from "@/lib/boeken";
import { Link } from "react-router-dom";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { useNoindex } from "@/lib/noindex";
import LesblokkenBeheer from "@/components/beheer/LesblokkenBeheer";
import FotosBeheer from "@/components/beheer/FotosBeheer";
import CursussenBeheer from "@/components/beheer/CursussenBeheer";
import Rooster from "@/components/beheer/Rooster";
import Kortingsacties from "@/components/beheer/Kortingsacties";
import Mail from "@/components/beheer/Mail";
import Accounts from "@/components/beheer/Accounts";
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
      <div className="flex flex-col gap-3">
        {klaar && <p role="status" className="m-0 font-semibold text-aubergine">Je wachtwoord is opgeslagen. Voortaan kun je daarmee inloggen.</p>}
        <button type="button" onClick={() => { setOpen(true); setKlaar(false); }} className={`${knopSecundair} self-start`}>
          Wachtwoord instellen of wijzigen
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={opslaan} noValidate className="flex max-w-[560px] flex-col gap-4">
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

const Overzicht = () => {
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
    <div className="flex flex-col gap-5">
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>

      {rijen === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}

      {rijen !== null && <Aanmeldingen rijen={rijen} onVerwijder={verwijder} />}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------
// Dashboard: blokken die open en dicht gaan, met een menu bovenin.

const BLOKKEN = [
  { id: "rooster", titel: "Rooster en deelnemers", uitleg: "Kalender per maand, wie er komt en een les toevoegen of verplaatsen." },
  { id: "cursussen", titel: "Cursussen", uitleg: "Naam, prijs, plekken en de beschrijvingen op de site aanpassen." },
  { id: "mail", titel: "Mail", uitleg: "Mail van cursisten en vragen via de site lezen en beantwoorden." },
  { id: "acties", titel: "Kortingsacties", uitleg: "Openingsacties aan- en uitzetten en zelf een nieuwe actie maken." },
  { id: "lessen", titel: "Lessen op de site", uitleg: "De lesblokken onder Wat je kunt verwachten." },
  { id: "fotos", titel: "Foto's op de site", uitleg: "De foto's onder de lessen." },
  { id: "aanmeldingen", titel: "Aanmeldingen", uitleg: "Wie zich via het formulier op de site aanmeldde." },
  { id: "accounts", titel: "Accounts", uitleg: "Alle deelnemers, met hun kinderen, lessen en strippenkaarten." },
  { id: "wachtwoord", titel: "Wachtwoord", uitleg: "Je eigen wachtwoord voor het beheer." },
] as const;
type BlokId = (typeof BLOKKEN)[number]["id"];

type Stand = {
  volgende: { les: string; begint_op: string; bezet: number; plekken: number } | null;
  dezeWeek: number;
  aanmeldingen: number | null;
  ongelezen: number | null;
};

/** Korte stand voor op de dichte blokken. Gaat iets mis, dan blijven de samenvattingen gewoon weg. */
function useStand() {
  const [stand, setStand] = useState<Stand | null>(null);
  const [teller, setTeller] = useState(0);
  useEffect(() => {
    let actief = true;
    Promise.all([
      supabase.rpc("beheer_rooster"),
      supabase.from("aanmeldingen").select("id"),
      supabase.from("mail_gesprekken").select("ongelezen"),
    ]).then(([r, a, m]) => {
      if (!actief) return;
      const nu = Date.now();
      const week = nu + 7 * 24 * 3600 * 1000;
      const komend = ((r.data ?? []) as { les: string; begint_op: string; status: string; bezet: number; plekken: number }[])
        .filter((m) => m.status === "gepland" && new Date(m.begint_op).getTime() > nu)
        .sort((x, y) => x.begint_op.localeCompare(y.begint_op));
      setStand({
        volgende: r.error ? null : (komend[0] ?? null),
        dezeWeek: komend.filter((m) => new Date(m.begint_op).getTime() < week).length,
        aanmeldingen: a.error ? null : (a.data ?? []).length,
        ongelezen: m.error ? null : ((m.data ?? []) as { ongelezen: number }[]).filter((g) => g.ongelezen > 0).length,
      });
    });
    return () => {
      actief = false;
    };
  }, [teller]);
  return { stand, ververs: useCallback(() => setTeller((t) => t + 1), []) };
}

const menuLink =
  "flex min-h-[44px] w-full cursor-pointer items-center rounded-xl border-0 bg-transparent px-3 text-left font-semibold text-aubergine no-underline hover:bg-roze";

const Menu = ({ onGa, onAllesDicht, onUitloggen }: { onGa: (id: BlokId) => void; onAllesDicht: () => void; onUitloggen: () => void }) => {
  const [open, setOpen] = useState(false);
  const paneel = useRef<HTMLDivElement>(null);

  // Sluiten met Escape of met een tik buiten het menu.
  useEffect(() => {
    if (!open) return;
    const toets = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const tik = (e: PointerEvent) => !paneel.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", toets);
    document.addEventListener("pointerdown", tik);
    return () => {
      document.removeEventListener("keydown", toets);
      document.removeEventListener("pointerdown", tik);
    };
  }, [open]);

  const kies = (doe: () => void) => () => {
    setOpen(false);
    doe();
  };

  return (
    <div ref={paneel} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="beheer-menu"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-aubergine bg-white px-4 font-semibold text-aubergine"
      >
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none">
          {open ? (
            <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
        Menu
      </button>
      {open && (
        <nav
          id="beheer-menu"
          aria-label="Beheer"
          className="absolute right-0 top-full z-30 mt-2 flex w-[min(20rem,calc(100vw-2rem))] flex-col gap-1 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-roze"
        >
          {BLOKKEN.map((b) => (
            <button key={b.id} type="button" onClick={kies(() => onGa(b.id))} className={menuLink}>{b.titel}</button>
          ))}
          <hr className="my-1 border-roze" />
          <button type="button" onClick={kies(onAllesDicht)} className={menuLink}>Alle blokken sluiten</button>
          <Link to="/" reloadDocument className={menuLink}>Naar de site</Link>
          <button type="button" onClick={kies(onUitloggen)} className={menuLink}>Uitloggen</button>
        </nav>
      )}
    </div>
  );
};

const Dashboard = ({ onUitloggen }: { onUitloggen: () => void }) => {
  const { open, wissel, ga, alleDicht } = useOpenBlokken(["rooster"]);
  const { stand, ververs } = useStand();

  const samenvatting: Partial<Record<BlokId, string>> = {
    rooster: stand?.volgende
      ? `Volgende: ${stand.volgende.les}, ${dag(stand.volgende.begint_op)} om ${tijd(stand.volgende.begint_op)} · ${stand.volgende.bezet} van ${stand.volgende.plekken}${
          stand.dezeWeek > 1 ? ` · ${stand.dezeWeek} lessen deze week` : ""
        }`
      : undefined,
    aanmeldingen: stand?.aanmeldingen != null ? (stand.aanmeldingen === 1 ? "1 aanmelding" : `${stand.aanmeldingen} aanmeldingen`) : undefined,
    mail: stand?.ongelezen ? (stand.ongelezen === 1 ? "1 gesprek met nieuwe mail" : `${stand.ongelezen} gesprekken met nieuwe mail`) : undefined,
  };

  const inhoud: Record<BlokId, ReactNode> = {
    rooster: <Rooster />,
    cursussen: <CursussenBeheer />,
    mail: <Mail onVeranderd={ververs} />,
    acties: <Kortingsacties />,
    lessen: <LesblokkenBeheer />,
    fotos: <FotosBeheer />,
    aanmeldingen: <Overzicht />,
    accounts: <Accounts />,
    wachtwoord: <WachtwoordInstellen />,
  };

  return (
    <>
      <Kopbalk>
        <Menu onGa={ga} onAllesDicht={alleDicht} onUitloggen={onUitloggen} />
      </Kopbalk>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
        {BLOKKEN.map((b) => (
          <Blok
            key={b.id}
            id={b.id}
            titel={b.titel}
            uitleg={b.uitleg}
            samenvatting={samenvatting[b.id]}
            open={open.includes(b.id)}
            onWissel={() => wissel(b.id)}
          >
            {inhoud[b.id]}
          </Blok>
        ))}
      </div>
    </>
  );
};

/** Kop van het beheer: blijft bovenaan staan tijdens het scrollen. */
const Kopbalk = ({ children }: { children?: ReactNode }) => (
  <div className="sticky top-0 z-20 -mx-4 flex items-center justify-between gap-3 bg-roze/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
    <h1 className="m-0 font-kop text-2xl font-medium text-magenta sm:text-3xl">Naald&amp;Raad · beheer</h1>
    {children ?? <Link to="/" reloadDocument className="inline-flex min-h-[44px] items-center font-semibold">Naar de site</Link>}
  </div>
);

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
    <div className="min-h-screen bg-roze px-4 pb-10 sm:px-6">
      <main className={`mx-auto flex flex-col gap-6 ${status === "beheerder" ? "max-w-[1200px]" : "max-w-[760px]"}`}>
        {status !== "beheerder" && <Kopbalk />}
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
        {status === "beheerder" && <Dashboard onUitloggen={uitloggen} />}
      </main>
    </div>
  );
};

export default Beheer;

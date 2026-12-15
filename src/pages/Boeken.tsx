import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Kader, { kaart, knopPrimair, knopSecundair } from "@/components/boeken/Kader";
import Agenda from "@/components/boeken/Agenda";
import KinderenAanmelden from "@/components/boeken/KinderenAanmelden";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { supabase } from "@/integrations/supabase/client";
import { useSessie } from "@/lib/account";
import { TURNSTILE_SITE_KEY } from "@/lib/config";
import {
  BoekFout,
  FILTERS,
  agendaItems,
  besteActie,
  boekCursus,
  boekLosseLes,
  boekMetStrip,
  dagEnTijd,
  dagKort,
  datum,
  euro,
  haalAanbod,
  haalEnKoppelAccount,
  haalOverzicht,
  isGratisKinderles,
  leesFilter,
  koopKaart,
  onthoudCode,
  onthoudenCode,
  startBetaling,
  tijdvak,
  type Aanbod,
  type ActieDoel,
  type Acties,
  type AgendaItem,
  type Cursus,
  type Doelgroep,
  type Kaartsoort,
  type Lesmoment,
  type Overzicht,
} from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";
import { cn } from "@/lib/utils";

type BetaalKeuze = { soort: "les"; les: Lesmoment } | { soort: "kaart"; kaart: Kaartsoort } | { soort: "cursus"; cursus: Cursus };
/** Gratis kinderlessen gaan niet langs afrekenen maar via het ouderaccount. */
type Keuze = BetaalKeuze | { soort: "kinderen"; les: Lesmoment };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Prijs na de eenmalige openingskorting op een gewone strippenkaart (de database rekent hetzelfde). */
const metProcent = (cent: number, procent: number) => cent - Math.round((cent * procent) / 100);

/** De korting op een strippenkaart: de openingskorting of een eigen actie, net wat het meeste geeft. */
const kaartKorting = (k: Kaartsoort, acties: Acties | undefined): { tekst: string; prijs: number; eenmalig: boolean } | null => {
  if (k.actie) return null;
  const eigen = besteActie(acties, "strippenkaart", k.prijs_cent);
  const opening = acties?.strip_procent ? metProcent(k.prijs_cent, acties.strip_procent.procent) : null;
  if (opening !== null && (!eigen || opening <= k.prijs_cent - eigen.korting)) return { tekst: "Met openingskorting", prijs: opening, eenmalig: true };
  return eigen ? { tekst: `Met ${eigen.naam}`, prijs: k.prijs_cent - eigen.korting, eenmalig: false } : null;
};

const ACTIE_OP: Record<ActieDoel, string> = { losse_les: "een losse les", strippenkaart: "een strippenkaart", cursus: "een cursus" };

/** Balkjes voor de acties die Judith zelf heeft toegevoegd. Loopt er niets, dan staat hier niets. */
const EigenActies = ({ acties, doel }: { acties: Acties | undefined; doel: ActieDoel }) => (
  <>
    {(acties?.eigen ?? [])
      .filter((a) => a.geldt_voor === doel)
      .map((a) => (
        <p key={a.id} className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-3 text-aubergine">
          <strong>{a.naam}.</strong> Je krijgt {a.procent ? `${a.procent}%` : euro(a.korting_cent ?? 0)} korting op {ACTIE_OP[doel]}, tot en
          met {datum(`${a.tot}T12:00:00Z`)}.
        </p>
      ))}
  </>
);

/** Wie is ingelogd: de boeking komt op het e-mailadres van het account, zodat hij in Mijn account staat. */
type Ingelogd = { voornaam: string; email: string; inlog: string };

/** Boeken kan alleen met een account (besluit John 15-12). Na het inloggen komt iemand terug bij wat er gekozen was. */
const AccountNodig = ({ keuze, beheerder, onSluit }: { keuze: BetaalKeuze; beheerder: boolean; onSluit: () => void }) => {
  const terug =
    keuze.soort === "les" ? `/boeken?les=${keuze.les.id}` : keuze.soort === "cursus" ? `/boeken?deel=cursus&cursus=${keuze.cursus.id}` : "/boeken?deel=kaart";
  return (
    <section className={`${kaart} flex flex-col gap-4 border-2 border-magenta`} aria-labelledby="account-nodig-kop">
      <h2 id="account-nodig-kop" className="kop-h2">{beheerder ? "Boeken met een eigen account" : "Log in om te boeken"}</h2>
      <p className="m-0">
        {keuze.soort === "les" ? (
          <><strong>{keuze.les.les}</strong>, {dagEnTijd(keuze.les.begint_op)}.</>
        ) : keuze.soort === "cursus" ? (
          <><strong>{keuze.cursus.naam}</strong>, {keuze.cursus.lessen.length} lessen vanaf {dagEnTijd(keuze.cursus.lessen[0])}.</>
        ) : (
          <><strong>{keuze.kaart.naam}</strong>, {euro(keuze.kaart.prijs_cent)}.</>
        )}
      </p>
      <p className="m-0">
        {beheerder
          ? "Je bent nu ingelogd op het beheer. Log daar uit en maak een gewoon account aan als je zelf een les wilt boeken."
          : "Boeken doe je met een account. Daarin vind je je lessen, je strippen en je facturen terug, en je kunt een les zelf verzetten of afzeggen."}
      </p>
      <div className="flex flex-wrap gap-3">
        {!beheerder && (
          <>
            <Link to={`/inloggen?na=${encodeURIComponent(terug)}`} className={knopPrimair}>Inloggen</Link>
            <Link to={`/registreren?na=${encodeURIComponent(terug)}`} className={knopSecundair}>Account aanmaken</Link>
          </>
        )}
        <button type="button" onClick={onSluit} className={knopSecundair}>Terug</button>
      </div>
    </section>
  );
};

/**
 * Naam bevestigen, daarna door naar Mollie.
 * In proefmodus (alleen lokaal) gaat het via de oude route naar het nagebootste betaalscherm.
 */
const Afrekenen = ({
  keuze,
  proefmodus,
  ingelogd,
  acties,
  onSluit,
}: {
  keuze: BetaalKeuze;
  proefmodus: boolean;
  ingelogd: Ingelogd;
  acties: Acties | undefined;
  onSluit: () => void;
}) => {
  const navigeer = useNavigate();
  const [voornaam, setVoornaam] = useState(ingelogd.voornaam);
  const [honing, setHoning] = useState("");
  const [kortingscode, setKortingscode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);
  const lesActie = keuze.soort === "les" ? besteActie(acties, "losse_les", keuze.les.prijs_cent) : null;
  const cursusActie = keuze.soort === "cursus" ? besteActie(acties, "cursus", keuze.cursus.prijs_cent) : null;
  const korting = keuze.soort === "kaart" ? kaartKorting(keuze.kaart, acties) : null;

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    const naam = voornaam.trim();
    const adres = ingelogd.email;
    if (!naam) return setFout("Vul je voornaam in.");
    const code = keuze.soort === "les" ? kortingscode.replace(/[\s-]/g, "").toUpperCase() : "";
    if (code && !/^[A-Z0-9]{1,20}$/.test(code)) return setFout("Deze kortingscode klopt niet. Kijk of je hem goed hebt overgenomen.");
    if (!proefmodus && !token) return setFout("We controleren nog even of je geen robot bent. Probeer het zo nog eens.");
    setBezig(true);
    setFout("");
    if (!proefmodus) {
      try {
        const soort = keuze.soort === "les" ? "losse_les" : keuze.soort === "cursus" ? "cursus" : "strippenkaart";
        const id = keuze.soort === "les" ? keuze.les.id : keuze.soort === "cursus" ? keuze.cursus.id : keuze.kaart.id;
        const { checkout_url } = await startBetaling(ingelogd.inlog, { soort, id, voornaam: naam, token: token!, website: honing, ...(code ? { code } : {}) });
        // Naar Mollie. Na het betalen stuurt Mollie de bezoeker terug naar /boeken/betalen/<id>.
        window.location.assign(checkout_url);
      } catch (err) {
        setBezig(false);
        turnstileRef.current?.reset(); // een token geldt maar één keer
        setFout(err instanceof BoekFout ? err.message : "Er ging iets mis. Probeer het zo nog een keer.");
      }
      return;
    }
    try {
      const { betaling_id } =
        keuze.soort === "les"
          ? await boekLosseLes(keuze.les.id, naam, adres, code)
          : keuze.soort === "cursus"
            ? await boekCursus(keuze.cursus.id, naam, adres)
            : await koopKaart(keuze.kaart.id, naam, adres);
      navigeer(`/boeken/betalen/${betaling_id}`);
    } catch (err) {
      setBezig(false);
      setFout(err instanceof BoekFout ? err.message : "Er ging iets mis. Probeer het zo nog een keer.");
    }
  };

  return (
    <form onSubmit={verstuur} noValidate className={`${kaart} flex flex-col gap-4 border-2 border-magenta`} aria-labelledby="afrekenen-kop">
      <h2 id="afrekenen-kop" className="kop-h2">
        {keuze.soort === "les" ? "Les boeken" : keuze.soort === "cursus" ? "Cursus boeken" : "Strippenkaart kopen"}
      </h2>
      <p className="m-0">
        {keuze.soort === "les" ? (
          <>
            <strong>{keuze.les.les}</strong>, {dagEnTijd(keuze.les.begint_op)}. Je betaalt{" "}
            {euro(keuze.les.prijs_cent - (lesActie?.korting ?? 0))}
            {lesActie && `, met ${euro(lesActie.korting)} korting door ${lesActie.naam}`}.
          </>
        ) : keuze.soort === "cursus" ? (
          <>
            <strong>{keuze.cursus.naam}</strong>, {keuze.cursus.lessen.length} lessen vanaf{" "}
            {dagEnTijd(keuze.cursus.lessen[0])}. Je betaalt{" "}
            {euro(keuze.cursus.prijs_cent - (cursusActie?.korting ?? 0))} voor de hele cursus
            {cursusActie && `, met ${euro(cursusActie.korting)} korting door ${cursusActie.naam}`}.
          </>
        ) : (
          <>
            <strong>{keuze.kaart.naam}</strong> voor {euro(keuze.kaart.prijs_cent)}. De kaart is {keuze.kaart.geldig_maanden} maanden
            geldig vanaf vandaag en staat op jouw naam.
            {korting?.eenmalig && acties?.strip_procent && (
              <>
                {" "}Bij de opening krijg je eenmalig {acties.strip_procent.procent}% korting, dan betaal je {euro(korting.prijs)}. Kreeg
                je die korting al eens op dit e-mailadres, dan geldt de gewone prijs. Bij het betalen zie je het bedrag.
              </>
            )}
            {korting && !korting.eenmalig && ` ${korting.tekst} betaal je ${euro(korting.prijs)}.`}
          </>
        )}
      </p>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="boek-naam" className="font-bold">Voornaam</label>
        <input id="boek-naam" autoComplete="given-name" maxLength={60} value={voornaam} onChange={(e) => setVoornaam(e.target.value)} className="invoer" />
      </div>
      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor="boek-mail" className="font-bold">E-mailadres</label>
        <input
          id="boek-mail"
          type="email"
          autoComplete="email"
          value={ingelogd.email}
          readOnly
          aria-describedby="boek-mail-uitleg"
          className="invoer bg-creme text-gedempt"
        />
        <span id="boek-mail-uitleg" className="text-[0.9375rem] text-gedempt">
          Je bent ingelogd. De boeking en de factuur komen in je account te staan.
        </span>
      </div>
      {keuze.soort === "les" && (
        <div className="flex flex-col gap-[0.35rem]">
          <label htmlFor="boek-kortingscode" className="font-bold">Kortingscode <span className="font-normal text-gedempt">(als je er een hebt)</span></label>
          <input
            id="boek-kortingscode"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={24}
            value={kortingscode}
            aria-describedby="boek-kortingscode-uitleg"
            onChange={(e) => setKortingscode(e.target.value)}
            className="invoer max-w-[14rem] font-mono uppercase tracking-[0.1em]"
          />
          <span id="boek-kortingscode-uitleg" className="text-[0.9375rem] text-gedempt">
            Met een code gaat de korting er bij het betalen af.
          </span>
        </div>
      )}
      {/* Honeypot: onzichtbaar voor mensen, bots vullen het in. */}
      <div className="sr-only-veld" aria-hidden="true">
        <label htmlFor="boek-website">Website (niet invullen)</label>
        <input id="boek-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honing} onChange={(e) => setHoning(e.target.value)} />
      </div>
      {!proefmodus && <Turnstile ref={turnstileRef} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setToken(null)} />}
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={bezig} className={knopPrimair}>{bezig ? "Even geduld…" : "Naar betalen"}</button>
        <button type="button" onClick={onSluit} className={knopSecundair}>Terug</button>
      </div>
    </form>
  );
};

type Deel = "les" | "kaart" | "cursus";
const DELEN: { id: Deel; tekst: string }[] = [
  { id: "les", tekst: "Les boeken" },
  { id: "kaart", tekst: "Strippenkaart kopen" },
  { id: "cursus", tekst: "Cursus kopen" },
];
/** "kopen" staat nog in oudere links; daar stonden de strippenkaarten en cursussen samen. */
const leesDeel = (s: string | null): Deel => (s === "cursus" ? "cursus" : s === "kaart" || s === "kopen" ? "kaart" : "les");

const tekstKnop = "cursor-pointer border-0 bg-transparent p-0 font-semibold text-aubergine underline";

const Boeken = () => {
  useNoindex("Lessen boeken – Naald&Raad");
  const [aanbod, setAanbod] = useState<Aanbod | null>(null);
  const [mijn, setMijn] = useState<Overzicht | null>(null);
  const [code, setCode] = useState(() => onthoudenCode());
  const sessie = useSessie();
  // undefined: we weten nog niet of er iemand is ingelogd. null: niet ingelogd, of een beheerder zonder eigen account.
  const [ingelogd, setIngelogd] = useState<Ingelogd | null | undefined>(undefined);

  // Ingelogd: naam en adres alvast invullen, en de strippen van het account tonen ook als de link uit de mail
  // niet op dit apparaat is geopend.
  useEffect(() => {
    if (sessie === undefined) return;
    // De beheerder in de proefversie heeft geen e-mailadres.
    if (!sessie?.user.email || !EMAIL_RE.test(sessie.user.email)) return setIngelogd(null);
    let actief = true;
    const email = sessie.user.email.toLowerCase();
    supabase.from("profielen").select("voornaam").eq("id", sessie.user.id).maybeSingle().then(({ data }) => {
      // Zonder profiel is het een beheerder: die heeft geen klantaccount en kan niet boeken.
      if (actief) setIngelogd(data ? { voornaam: (data as { voornaam: string }).voornaam, email, inlog: sessie.access_token } : null);
    });
    haalEnKoppelAccount(sessie.access_token)
      .then(() => {
        // De code van het account, of geen als de link op dit apparaat van iemand anders was.
        if (actief) setCode(onthoudenCode());
      })
      .catch(() => undefined);
    return () => {
      actief = false;
    };
  }, [sessie]);
  const [keuze, setKeuze] = useState<Keuze | null>(null);
  // Drie delen: een les boeken, een strippenkaart kopen of een cursus kopen. Het deel staat in de url (?deel=kaart),
  // net als het filter (?aanbod=kids-studio) en een les of cursus waar iemand op klikte (?les= en ?cursus=).
  // Zo opent een link vanaf de site, uit het account of uit een mail meteen op de goede plek.
  const [params, setParams] = useSearchParams();
  const deel = leesDeel(params.get("deel"));
  const filter = leesFilter(params.get("aanbod"));
  const startles = params.get("les");
  const gekozenCursus = params.get("cursus");
  const ga = (d: Deel, extra: Record<string, string> = {}) =>
    setParams({ ...(d === "les" ? {} : { deel: d }), ...(filter === "alles" ? {} : { aanbod: filter }), ...extra });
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

  // Een kaart geldt alleen voor lessen van de eigen doelgroep: de Kids Studio heeft een eigen strippenkaart.
  const strippenVoor = (doelgroep: Doelgroep) =>
    (mijn?.kaarten ?? []).filter((k) => !k.verlopen && k.doelgroep === doelgroep).reduce((som, k) => som + k.saldo, 0);
  const strippen = strippenVoor("volwassenen");
  const kidsStrippen = strippenVoor("kinderen");
  const aantal = (n: number) => (n === 1 ? "1 strip" : `${n} strippen`);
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

  // Vanuit de agenda naar het blok van de cursus: in beeld en met de focus erop.
  const geladen = !!aanbod;
  useEffect(() => {
    if (deel !== "cursus" || !gekozenCursus || !geladen || keuze) return;
    const el = document.getElementById(`cursus-${gekozenCursus}`);
    const rustig = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ behavior: rustig ? "auto" : "smooth", block: "center" });
  }, [deel, gekozenCursus, geladen, keuze]);

  // Een andere keuze uit het menu terwijl iemand aan het afrekenen is: sluit het afrekenen.
  useEffect(() => setKeuze(null), [params]);

  const items = useMemo(() => (aanbod ? agendaItems(aanbod, filter) : []), [aanbod, filter]);
  // Alleen filters waar ook iets onder staat.
  const filters = useMemo(() => (aanbod ? FILTERS.filter((f) => f.id === filter || agendaItems(aanbod, f.id).length > 0) : []), [aanbod, filter]);
  const kaarten = (aanbod?.kaarten ?? []).filter((k) =>
    filter === "kids-studio" ? k.doelgroep === "kinderen" : filter === "eigen-project" ? k.doelgroep === "volwassenen" : true,
  );

  const lesKnoppen = (item: AgendaItem) => {
    if (item.soort === "cursus") {
      return (
        <button type="button" onClick={() => ga("cursus", { cursus: item.cursus.id })} className={knopPrimair}>
          Bekijk de cursus
        </button>
      );
    }
    const { les } = item;
    if (isGratisKinderles(les)) {
      return les.vrij === 0 ? null : (
        <button type="button" onClick={() => kies({ soort: "kinderen", les })} className={knopPrimair}>Kinderen aanmelden</button>
      );
    }
    if (geboekt.has(les.id)) return <span className="font-semibold text-magenta">Je staat erbij</span>;
    if (les.vrij === 0) return null;
    const kanMetStrip = !!mijn && les.strip_geldig && strippenVoor(les.doelgroep) > 0;
    return (
      <>
        {kanMetStrip && (
          <button type="button" disabled={bezig === les.id} onClick={() => metStrip(les)} className={knopPrimair}>
            {bezig === les.id ? "Even geduld…" : "Boek met strip"}
          </button>
        )}
        <button type="button" onClick={() => kies({ soort: "les", les })} className={kanMetStrip ? knopSecundair : knopPrimair}>
          Losse les
        </button>
      </>
    );
  };

  const kies = (k: Keuze) => {
    setKeuze(k);
    setFout("");
    setMelding("");
    window.scrollTo({ top: 0 });
  };

  return (
    <Kader titel="Lessen boeken" proef={aanbod?.proefmodus ?? false} breed={!keuze}>
      {keuze && keuze.soort === "kinderen" && (
        <KinderenAanmelden
          les={keuze.les}
          max={aanbod?.max_kinderen_per_les ?? 2}
          onSluit={() => setKeuze(null)}
          onKlaar={(tekst) => {
            setKeuze(null);
            setMelding(tekst);
            laad();
          }}
        />
      )}
      {keuze && keuze.soort !== "kinderen" && ingelogd === undefined && <p className={`${kaart} m-0`}>Laden…</p>}
      {keuze && keuze.soort !== "kinderen" && ingelogd === null && (
        <AccountNodig keuze={keuze} beheerder={!!sessie} onSluit={() => setKeuze(null)} />
      )}
      {keuze && keuze.soort !== "kinderen" && ingelogd && (
        <Afrekenen
          key={ingelogd.email}
          keuze={keuze}
          proefmodus={aanbod?.proefmodus ?? false}
          ingelogd={ingelogd}
          acties={aanbod?.acties}
          onSluit={() => setKeuze(null)}
        />
      )}

      {mijn && !keuze && (
        <p className={`${kaart} m-0`}>
          Hoi {mijn.voornaam}, je hebt{" "}
          <strong>
            {strippen + kidsStrippen === 0
              ? "geen strippen"
              : kidsStrippen === 0
                ? `nog ${aantal(strippen)}`
                : strippen === 0
                  ? `nog ${aantal(kidsStrippen)} voor de Kids Studio`
                  : `nog ${aantal(strippen)} en ${aantal(kidsStrippen)} voor de Kids Studio`}
          </strong>
          .
        </p>
      )}

      <p role="alert" className={fout ? `${kaart} m-0 font-semibold text-fout` : "sr-only"}>{fout}</p>
      <p role="status" className={melding ? `${kaart} m-0 font-semibold text-aubergine` : "sr-only"}>{melding}</p>

      {!keuze && (
        <div role="tablist" aria-label="Wat wil je doen?" className="grid gap-2 sm:grid-cols-3">
          {DELEN.map((d) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              id={`tab-${d.id}`}
              aria-controls={`deel-${d.id}`}
              aria-selected={deel === d.id}
              onClick={() => ga(d.id)}
              className={cn(
                "min-h-[52px] cursor-pointer rounded-2xl border-[1.5px] border-aubergine px-4 text-center font-bold",
                deel === d.id ? "bg-aubergine text-white" : "bg-white text-aubergine hover:bg-creme",
              )}
              style={{ fontFamily: "inherit", fontSize: "inherit" }}
            >
              {d.tekst}
            </button>
          ))}
        </div>
      )}

      {!keuze && deel === "les" && (
        <div role="tabpanel" id="deel-les" aria-labelledby="tab-les">
          <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="agenda-kop">
            <div className="flex flex-col gap-3">
              <h2 id="agenda-kop" className="kop-h2">Agenda</h2>
              <p className="m-0">
                Je boekt met een{" "}
                <button type="button" onClick={() => ga("kaart")} className={tekstKnop}>strippenkaart</button> of een losse les. Een{" "}
                <button type="button" onClick={() => ga("cursus")} className={tekstKnop}>cursus</button> koop je in één keer. Nog niets
                gekocht? Begin daar.
              </p>
              <p className="m-0 text-gedempt">
                Een les kun je kosteloos afzeggen of verzetten tot {aanbod?.afzegtermijn_uren ?? 24} uur voordat hij begint.
              </p>
              {aanbod?.acties?.tweede_les && (
                <p className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-3 text-aubergine">
                  <strong>Openingsactie.</strong> Betaal je een losse les, dan krijg je een code voor{" "}
                  {euro(aanbod.acties.tweede_les.korting_cent)} korting op een volgende losse les. Die is voor jezelf of voor een
                  vriend of vriendin die je meeneemt.
                </p>
              )}
              <EigenActies acties={aanbod?.acties} doel="losse_les" />
            </div>
            {filters.length > 2 && (
              <div role="group" aria-label="Wat wil je zien?" className="flex flex-wrap gap-2">
                {filters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => setParams(f.id === "alles" ? {} : { aanbod: f.id }, { replace: true })}
                    className={cn(
                      "min-h-[44px] cursor-pointer rounded-full border-[1.5px] px-4 text-[0.9375rem] font-semibold",
                      filter === f.id ? "border-magenta bg-magenta text-white" : "border-oudroze bg-white text-aubergine hover:border-aubergine",
                    )}
                    style={{ fontFamily: "inherit" }}
                  >
                    {f.naam}
                  </button>
                ))}
              </div>
            )}
            {!aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
            {aanbod && (
              <Agenda
                key={`${filter}-${startles ?? ""}`}
                items={items}
                start={startles}
                leeg={filter === "alles" ? undefined : "Hiervoor staat nu niets in de agenda."}
                onCursus={(item) => ga("cursus", { cursus: item.cursus.id })}
                actie={lesKnoppen}
              />
            )}
          </section>
        </div>
      )}

      {!keuze && deel === "kaart" && (
        <div role="tabpanel" id="deel-kaart" aria-labelledby="tab-kaart">
          <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="kaarten-kop">
            <div className="flex flex-col gap-3">
              <h2 id="kaarten-kop" className="kop-h2">Strippenkaarten</h2>
              <p className="m-0 text-gedempt">
                Met een strippenkaart boek je voordeliger en kies je per keer je les. De kaart is persoonlijk. De Kids Studio heeft
                een eigen strippenkaart.
              </p>
              {aanbod?.acties?.strip_procent && (
                <p className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-3 text-aubergine">
                  <strong>Openingsactie.</strong> Op je eerste strippenkaart krijg je {aanbod.acties.strip_procent.procent}% korting.
                  {aanbod.acties.kaart_drie ? " De kaart van drie lessen heeft al een actieprijs." : ""}
                </p>
              )}
              <EigenActies acties={aanbod?.acties} doel="strippenkaart" />
              {kaarten.length < (aanbod?.kaarten.length ?? 0) && (
                <p className="m-0">
                  Je ziet de kaarten voor {filter === "kids-studio" ? "de Kids Studio" : "volwassenen"}.{" "}
                  <button type="button" onClick={() => setParams({ deel: "kaart" }, { replace: true })} className={tekstKnop}>Toon alle kaarten</button>
                </p>
              )}
            </div>
            {!aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
            {aanbod && kaarten.length === 0 && <p className="m-0">Er zijn op dit moment geen strippenkaarten te koop.</p>}
            <ul className="m-0 grid list-none gap-2 p-0 lg:grid-cols-2">
              {kaarten.map((k) => {
                const korting = kaartKorting(k, aanbod?.acties);
                return (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-roze bg-creme p-4">
                    <div className="flex min-w-[12rem] flex-1 flex-col">
                      <span className="font-bold">
                        {k.naam}
                        {k.actie && <span className="ml-2 rounded-full bg-magenta px-2 py-[0.1rem] text-[0.8125rem] font-semibold text-white">Openingsactie</span>}
                      </span>
                      <span className="text-gedempt">
                        {k.doelgroep === "kinderen" ? "Alleen voor de Kids Studio · " : ""}
                        {euro(k.prijs_cent)} · {euro(Math.round(k.prijs_cent / k.strippen))} per les · {k.geldig_maanden} maanden geldig
                      </span>
                      {korting && <span className="text-[0.9375rem] font-semibold text-magenta">{korting.tekst} {euro(korting.prijs)}</span>}
                    </div>
                    <button type="button" onClick={() => kies({ soort: "kaart", kaart: k })} className={knopSecundair}>Kopen</button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}

      {!keuze && deel === "cursus" && (
        <div role="tabpanel" id="deel-cursus" aria-labelledby="tab-cursus">
          <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="cursussen-kop">
            <div className="flex flex-col gap-3">
              <h2 id="cursussen-kop" className="kop-h2">Cursussen</h2>
              <p className="m-0 text-gedempt">
                Een cursus boek je als geheel. Je betaalt één keer en je plek staat in alle lessen vast. Wat je leert, lees je bij{" "}
                <Link to="/cursussen">Cursussen en lessen</Link>.
              </p>
              <EigenActies acties={aanbod?.acties} doel="cursus" />
            </div>
            {!aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
            {aanbod && aanbod.cursussen.length === 0 && <p className="m-0">Er is op dit moment geen cursus te koop.</p>}
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {(aanbod?.cursussen ?? []).map((c) => {
                const korting = besteActie(aanbod?.acties, "cursus", c.prijs_cent);
                return (
                  <li
                    key={c.id}
                    id={`cursus-${c.id}`}
                    tabIndex={-1}
                    className={cn("flex flex-col gap-3 rounded-2xl border bg-creme p-4", gekozenCursus === c.id ? "border-magenta ring-1 ring-magenta" : "border-roze")}
                  >
                    <div className="flex flex-col">
                      <span className="font-bold text-aubergine">{c.naam}</span>
                      <span className="text-gedempt">
                        {c.lessen.length} lessen · {tijdvak(c.lessen[0], c.duur_minuten)} · {euro(c.prijs_cent)}
                      </span>
                      {korting && (
                        <span className="text-[0.9375rem] font-semibold text-magenta">Met {korting.naam} {euro(c.prijs_cent - korting.korting)}</span>
                      )}
                      <span>{c.lessen.map((l) => dagKort(l)).join(", ")}</span>
                      {c.toelichting && <span className="text-gedempt">{c.toelichting}</span>}
                      <span className={cn("text-[0.9375rem] font-semibold", c.vrij === 0 ? "text-fout" : "text-aubergine")}>
                        {c.vrij === 0 ? "Vol" : c.vrij === 1 ? "Nog 1 plek" : `Nog ${c.vrij} plekken`}
                      </span>
                    </div>
                    {c.vrij > 0 && (
                      <button type="button" onClick={() => kies({ soort: "cursus", cursus: c })} className={`${knopPrimair} self-start`}>
                        Boek de cursus
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </Kader>
  );
};

export default Boeken;

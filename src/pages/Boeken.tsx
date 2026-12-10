import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
  boekCursus,
  boekLosseLes,
  boekMetStrip,
  dagEnTijd,
  dagKort,
  euro,
  haalAanbod,
  haalEnKoppelAccount,
  haalOverzicht,
  isGratisKinderles,
  koopKaart,
  onthoudCode,
  onthoudenCode,
  startBetaling,
  tijdvak,
  type Aanbod,
  type Acties,
  type Cursus,
  type Doelgroep,
  type Kaartsoort,
  type Lesmoment,
  type Overzicht,
} from "@/lib/boeken";
import { useNoindex } from "@/lib/noindex";

type BetaalKeuze = { soort: "les"; les: Lesmoment } | { soort: "kaart"; kaart: Kaartsoort } | { soort: "cursus"; cursus: Cursus };
/** Gratis kinderlessen gaan niet langs afrekenen maar via het ouderaccount. */
type Keuze = BetaalKeuze | { soort: "kinderen"; les: Lesmoment };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Prijs na de eenmalige openingskorting op een gewone strippenkaart (de database rekent hetzelfde). */
const metProcent = (cent: number, procent: number) => cent - Math.round((cent * procent) / 100);

/** Wie is ingelogd: de boeking komt dan op het e-mailadres van het account, zodat hij in Mijn account staat. */
type Ingelogd = { voornaam: string; email: string };

/**
 * Naam en e-mailadres vragen, daarna door naar Mollie.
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
  ingelogd: Ingelogd | null;
  acties: Acties | undefined;
  onSluit: () => void;
}) => {
  const navigeer = useNavigate();
  const [voornaam, setVoornaam] = useState(ingelogd?.voornaam ?? "");
  const [email, setEmail] = useState(ingelogd?.email ?? "");
  const [honing, setHoning] = useState("");
  const [kortingscode, setKortingscode] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const turnstileRef = useRef<TurnstileHandle>(null);

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    const naam = voornaam.trim();
    const adres = email.trim().toLowerCase();
    if (!naam) return setFout("Vul je voornaam in.");
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    const code = keuze.soort === "les" ? kortingscode.replace(/[\s-]/g, "").toUpperCase() : "";
    if (code && !/^[A-Z0-9]{1,20}$/.test(code)) return setFout("Deze kortingscode klopt niet. Kijk of je hem goed hebt overgenomen.");
    if (!proefmodus && !token) return setFout("We controleren nog even of je geen robot bent. Probeer het zo nog eens.");
    setBezig(true);
    setFout("");
    if (!proefmodus) {
      try {
        const soort = keuze.soort === "les" ? "losse_les" : keuze.soort === "cursus" ? "cursus" : "strippenkaart";
        const id = keuze.soort === "les" ? keuze.les.id : keuze.soort === "cursus" ? keuze.cursus.id : keuze.kaart.id;
        const { checkout_url } = await startBetaling({ soort, id, voornaam: naam, email: adres, token: token!, website: honing, ...(code ? { code } : {}) });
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
            <strong>{keuze.les.les}</strong>, {dagEnTijd(keuze.les.begint_op)}. Je betaalt {euro(keuze.les.prijs_cent)}.
          </>
        ) : keuze.soort === "cursus" ? (
          <>
            <strong>{keuze.cursus.naam}</strong>, {keuze.cursus.lessen.length} lessen vanaf{" "}
            {dagEnTijd(keuze.cursus.lessen[0])}. Je betaalt {euro(keuze.cursus.prijs_cent)} voor de hele cursus.
          </>
        ) : (
          <>
            <strong>{keuze.kaart.naam}</strong> voor {euro(keuze.kaart.prijs_cent)}. De kaart is {keuze.kaart.geldig_maanden} maanden
            geldig vanaf vandaag en staat op jouw naam.
            {acties?.strip_procent && !keuze.kaart.actie && (
              <>
                {" "}Bij de opening krijg je eenmalig {acties.strip_procent.procent}% korting, dan betaal je{" "}
                {euro(metProcent(keuze.kaart.prijs_cent, acties.strip_procent.procent))}. Kreeg je die korting al eens op dit
                e-mailadres, dan geldt de gewone prijs. Bij het betalen zie je het bedrag.
              </>
            )}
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
          maxLength={254}
          value={email}
          readOnly={!!ingelogd}
          aria-describedby="boek-mail-uitleg"
          onChange={(e) => setEmail(e.target.value)}
          className={ingelogd ? "invoer bg-creme text-gedempt" : "invoer"}
        />
        <span id="boek-mail-uitleg" className="text-[0.9375rem] text-gedempt">
          {ingelogd ? (
            "Je bent ingelogd. De boeking en de factuur komen in je account te staan."
          ) : (
            <>
              Op dit adres staan straks je lessen en je strippen. Heb je een account? <Link to="/inloggen?na=/boeken">Log dan eerst in</Link>,
              dan vind je je lessen en facturen daar terug.
            </>
          )}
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

const Boeken = () => {
  useNoindex("Lessen boeken – Naald&Raad");
  const [aanbod, setAanbod] = useState<Aanbod | null>(null);
  const [mijn, setMijn] = useState<Overzicht | null>(null);
  const [code, setCode] = useState(() => onthoudenCode());
  const sessie = useSessie();
  const [ingelogd, setIngelogd] = useState<Ingelogd | null>(null);

  // Ingelogd: naam en adres alvast invullen, en de strippen van het account tonen ook als de link uit de mail
  // niet op dit apparaat is geopend.
  useEffect(() => {
    if (!sessie?.user.email) return setIngelogd(null);
    let actief = true;
    const email = sessie.user.email.toLowerCase();
    supabase.from("profielen").select("voornaam").eq("id", sessie.user.id).maybeSingle().then(({ data }) => {
      if (actief) setIngelogd({ voornaam: (data as { voornaam: string } | null)?.voornaam ?? "", email });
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
  // Twee delen: lessen inboeken, en strippenkaarten of cursussen kopen. Het deel staat in de url (?deel=kopen),
  // zodat een link vanaf de site of uit een mail meteen op het goede deel opent.
  const [params, setParams] = useSearchParams();
  const deel: "lessen" | "kopen" = params.get("deel") === "kopen" ? "kopen" : "lessen";
  const kiesDeel = (d: "lessen" | "kopen") => setParams(d === "kopen" ? { deel: "kopen" } : {}, { replace: true });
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

  const kies = (k: Keuze) => {
    setKeuze(k);
    setFout("");
    setMelding("");
    window.scrollTo({ top: 0 });
  };

  return (
    <Kader titel="Lessen boeken" proef={aanbod?.proefmodus ?? false}>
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
      {keuze && keuze.soort !== "kinderen" && (
        <Afrekenen
          key={ingelogd?.email ?? "gast"}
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
        <div role="tablist" aria-label="Wat wil je doen?" className="flex flex-wrap gap-2">
          {(
            [
              ["lessen", "Lessen boeken"],
              ["kopen", "Strippenkaart of cursus kopen"],
            ] as const
          ).map(([d, tekst]) => (
            <button
              key={d}
              type="button"
              role="tab"
              id={`tab-${d}`}
              aria-controls={`deel-${d}`}
              aria-selected={deel === d}
              onClick={() => kiesDeel(d)}
              className={
                deel === d
                  ? "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border-[1.5px] border-aubergine bg-aubergine px-5 font-semibold text-white"
                  : knopSecundair
              }
            >
              {tekst}
            </button>
          ))}
        </div>
      )}

      {!keuze && deel === "lessen" && (
        <div role="tabpanel" id="deel-lessen" aria-labelledby="tab-lessen" className="flex flex-col gap-6">
          <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="agenda-kop">
            <div className="flex flex-col gap-1">
              <h2 id="agenda-kop" className="kop-h2">Agenda</h2>
              <p className="m-0 text-gedempt">
                Kies een les. Afzeggen of verzetten kan kosteloos tot {aanbod?.afzegtermijn_uren ?? 24} uur voor de les begint.
              </p>
              {aanbod?.acties?.tweede_les && (
                <p className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-3 text-aubergine">
                  <strong>Openingsactie.</strong> Betaal je een losse les, dan krijg je een code voor{" "}
                  {euro(aanbod.acties.tweede_les.korting_cent)} korting op een volgende losse les. Die is voor jezelf of voor een
                  vriend of vriendin die je meeneemt.
                </p>
              )}
              {aanbod && (aanbod.kaarten.length > 0 || aanbod.cursussen.length > 0) && (
                <p className="m-0 text-gedempt">
                  Met strippen boeken of een hele cursus nemen? Die koop je onder{" "}
                  <button type="button" onClick={() => kiesDeel("kopen")} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-aubergine underline">
                    Strippenkaart of cursus kopen
                  </button>
                  .
                </p>
              )}
            </div>
            {!aanbod && !fout && <p className="m-0 text-gedempt">Laden…</p>}
            {aanbod && (
              <Agenda
                lessen={aanbod.agenda.filter((l) => l.status === "gepland")}
                actie={(les) => {
                  if (isGratisKinderles(les)) {
                    return les.vrij === 0 ? null : (
                      <button type="button" onClick={() => kies({ soort: "kinderen", les })} className={knopPrimair}>
                        Kinderen aanmelden
                      </button>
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
                      <button
                        type="button"
                        onClick={() => kies({ soort: "les", les })}
                        className={kanMetStrip ? knopSecundair : knopPrimair}
                      >
                        Losse les
                      </button>
                    </>
                  );
                }}
              />
            )}
          </section>
        </div>
      )}

      {!keuze && deel === "kopen" && (
        <div role="tabpanel" id="deel-kopen" aria-labelledby="tab-kopen" className="flex flex-col gap-6">
          {aanbod && aanbod.kaarten.length === 0 && aanbod.cursussen.length === 0 && (
            <p className={`${kaart} m-0`}>Er zijn op dit moment geen strippenkaarten of cursussen te koop.</p>
          )}
          {aanbod && aanbod.cursussen.length > 0 && (
            <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="cursussen-kop">
              <div className="flex flex-col gap-1">
                <h2 id="cursussen-kop" className="kop-h2">Cursussen</h2>
                <p className="m-0 text-gedempt">
                  Een cursus boek je als geheel. Je betaalt één keer en je plek staat in alle lessen vast.
                </p>
              </div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {aanbod.cursussen.map((c) => (
                  <li key={c.id} className="flex flex-col gap-3 rounded-2xl border border-roze bg-creme p-4">
                    <div className="flex flex-col">
                      <span className="font-bold text-aubergine">{c.naam}</span>
                      <span className="text-gedempt">
                        {c.lessen.length} lessen · {tijdvak(c.lessen[0], c.duur_minuten)} · {euro(c.prijs_cent)}
                      </span>
                      <span>{c.lessen.map((l) => dagKort(l)).join(", ")}</span>
                      {c.toelichting && <span className="text-gedempt">{c.toelichting}</span>}
                      <span className={c.vrij === 0 ? "text-[0.9375rem] font-semibold text-fout" : "text-[0.9375rem] font-semibold text-aubergine"}>
                        {c.vrij === 0 ? "Vol" : c.vrij === 1 ? "Nog 1 plek" : `Nog ${c.vrij} plekken`}
                      </span>
                    </div>
                    {c.vrij > 0 && (
                      <button type="button" onClick={() => kies({ soort: "cursus", cursus: c })} className={`${knopPrimair} self-start`}>
                        Boek de cursus
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {aanbod && aanbod.kaarten.length > 0 && (
            <section className={`${kaart} flex flex-col gap-5`} aria-labelledby="kaarten-kop">
              <div className="flex flex-col gap-1">
                <h2 id="kaarten-kop" className="kop-h2">Strippenkaarten</h2>
                <p className="m-0 text-gedempt">
                  Met een strippenkaart boek je voordeliger en kies je per keer je les. De kaart is persoonlijk. De Kids Studio heeft
                  een eigen strippenkaart.
                </p>
                {aanbod.acties?.strip_procent && (
                  <p className="m-0 rounded-2xl border-2 border-dashed border-magenta bg-creme p-3 text-aubergine">
                    <strong>Openingsactie.</strong> Op je eerste strippenkaart krijg je {aanbod.acties.strip_procent.procent}% korting.
                    {aanbod.acties.kaart_drie ? " De kaart van drie lessen heeft al een actieprijs." : ""}
                  </p>
                )}
              </div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {aanbod.kaarten.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-roze bg-creme p-4">
                    <div className="flex flex-col">
                      <span className="font-bold">
                        {k.naam}
                        {k.actie && <span className="ml-2 rounded-full bg-magenta px-2 py-[0.1rem] text-[0.8125rem] font-semibold text-white">Openingsactie</span>}
                      </span>
                      <span className="text-gedempt">
                        {k.doelgroep === "kinderen" ? "Alleen voor de Kids Studio · " : ""}
                        {euro(k.prijs_cent)} · {euro(Math.round(k.prijs_cent / k.strippen))} per les · {k.geldig_maanden} maanden geldig
                      </span>
                      {aanbod.acties?.strip_procent && !k.actie && (
                        <span className="text-[0.9375rem] font-semibold text-magenta">
                          Met openingskorting {euro(metProcent(k.prijs_cent, aanbod.acties.strip_procent.procent))}
                        </span>
                      )}
                    </div>
                    <button type="button" onClick={() => kies({ soort: "kaart", kaart: k })} className={knopSecundair}>Kopen</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Kader>
  );
};

export default Boeken;

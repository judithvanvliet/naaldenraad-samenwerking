import { useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/config";
import { supabase } from "@/integrations/supabase/client";
import {
  ALGEMENE_FOUT, EMAIL_RE, MIN_WACHTWOORD, TE_VAAK, TELEFOON_RE, controleerWachtwoord, isTeVaak, kaart, schoon, veiligDoel,
} from "@/lib/account";
import { onthoudDoel } from "@/lib/doel";
import { PRIVACY_VERSIE } from "@/lib/privacy";

const Registreren = () => {
  const [params] = useSearchParams();
  const doel = veiligDoel(params.get("na"));
  const [v, setV] = useState({ voornaam: "", achternaam: "", email: "", telefoon: "", wachtwoord: "", herhaal: "" });
  const [akkoord, setAkkoord] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [klaar, setKlaar] = useState(false);
  const turnstile = useRef<TurnstileHandle>(null);
  const navigeer = useNavigate();

  const zet = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((o) => ({ ...o, [k]: e.target.value }));

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    const email = schoon(v.email);
    const voornaam = v.voornaam.trim();
    const achternaam = v.achternaam.trim();
    const telefoon = v.telefoon.trim();
    if (!voornaam || voornaam.length > 60) return setFout("Vul je voornaam in.");
    if (!achternaam || achternaam.length > 80) return setFout("Vul je achternaam in.");
    if (!EMAIL_RE.test(email)) return setFout("Vul een geldig e-mailadres in.");
    if (!TELEFOON_RE.test(telefoon)) return setFout("Vul een telefoonnummer in, bijvoorbeeld 06 1234 5678.");
    if (!akkoord) return setFout("Geef aan dat je de privacyverklaring hebt gelezen.");
    if (TURNSTILE_SITE_KEY && !token) return setFout("Even geduld, de controle tegen spam is nog bezig.");
    setBezig(true);
    setFout("");
    const wwFout = await controleerWachtwoord(v.wachtwoord, v.herhaal);
    if (wwFout) {
      setBezig(false);
      return setFout(wwFout);
    }
    onthoudDoel(doel);
    const { error } = await supabase.auth.signUp({
      email,
      password: v.wachtwoord,
      options: {
        data: { voornaam, achternaam, telefoon, privacy_versie: PRIVACY_VERSIE },
        emailRedirectTo: `${window.location.origin}/account`,
        captchaToken: token ?? undefined,
      },
    });
    setBezig(false);
    turnstile.current?.reset();
    // Bestaat het adres al, dan geeft Supabase hetzelfde antwoord als bij een nieuw adres. Wij ook.
    if (!error) return setKlaar(true);
    if (isTeVaak(error)) return setFout(TE_VAAK);
    if (error.code === "weak_password") return setFout(`Kies een sterker wachtwoord van minstens ${MIN_WACHTWOORD} tekens.`);
    setFout(ALGEMENE_FOUT);
  };

  if (klaar) {
    return (
      <Kader titel="Account aanmaken">
        <div role="status" className={`${kaart} flex flex-col gap-3`}>
          <h2 className="kop-h2">Kijk in je mailbox</h2>
          <p className="m-0">
            We hebben een mail gestuurd naar {schoon(v.email)}. Klik op de link in die mail om je account te bevestigen, en daarna
            kun je inloggen en je kind aanmelden. Zie je niets, kijk dan ook even in de map met ongewenste mail.
          </p>
          <p className="m-0 text-gedempt">Had je al een account met dit adres? Dan kun je gewoon <Link to={`/inloggen?na=${encodeURIComponent(doel)}`}>inloggen</Link>.</p>
          {import.meta.env.VITE_PROEF === "true" && (
            <button
              type="button"
              className="knop-primair cursor-pointer self-start border-0"
              onClick={() =>
                import("@/proef/client").then(({ bevestigEnLogIn }) => {
                  if (bevestigEnLogIn(schoon(v.email))) navigeer("/account");
                })
              }
            >
              Proefversie: doe alsof je op de link in de mail klikt
            </button>
          )}
        </div>
      </Kader>
    );
  }

  return (
    <Kader titel="Account aanmaken">
      <form onSubmit={verstuur} noValidate className={`${kaart} flex flex-col gap-4`}>
        <p className="m-0 text-gedempt">
          Met een account meld je jezelf of je kinderen aan voor een les. Al een account? <Link to={`/inloggen?na=${encodeURIComponent(doel)}`}>Log in</Link>.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Veld id="r-voornaam" label="Voornaam">
            <input id="r-voornaam" autoComplete="given-name" value={v.voornaam} onChange={zet("voornaam")} className="invoer" maxLength={60} />
          </Veld>
          <Veld id="r-achternaam" label="Achternaam">
            <input id="r-achternaam" autoComplete="family-name" value={v.achternaam} onChange={zet("achternaam")} className="invoer" maxLength={80} />
          </Veld>
        </div>
        <Veld id="r-email" label="E-mailadres">
          <input id="r-email" type="email" autoComplete="email" value={v.email} onChange={zet("email")} className="invoer" />
        </Veld>
        <Veld id="r-telefoon" label="Telefoonnummer" uitleg="Zodat Judith je kan bellen als een les onverwacht niet doorgaat.">
          <input id="r-telefoon" type="tel" autoComplete="tel" value={v.telefoon} onChange={zet("telefoon")} className="invoer" aria-describedby="r-telefoon-uitleg" />
        </Veld>
        <Veld id="r-wachtwoord" label="Wachtwoord" uitleg={`Minstens ${MIN_WACHTWOORD} tekens. Een zin van een paar woorden werkt goed.`}>
          <input id="r-wachtwoord" type="password" autoComplete="new-password" value={v.wachtwoord} onChange={zet("wachtwoord")} className="invoer" aria-describedby="r-wachtwoord-uitleg" />
        </Veld>
        <Veld id="r-herhaal" label="Herhaal wachtwoord">
          <input id="r-herhaal" type="password" autoComplete="new-password" value={v.herhaal} onChange={zet("herhaal")} className="invoer" />
        </Veld>
        <label className="flex min-h-[44px] items-start gap-3">
          <input type="checkbox" checked={akkoord} onChange={(e) => setAkkoord(e.target.checked)} className="mt-1 h-5 w-5 shrink-0" />
          <span>Ik heb de <Link to="/privacy" target="_blank">privacyverklaring</Link> gelezen.</span>
        </label>
        {TURNSTILE_SITE_KEY && (
          <Turnstile ref={turnstile} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setFout("De controle tegen spam lukte niet. Ververs de pagina.")} />
        )}
        <Melding fout={fout} />
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Even geduld…" : "Account aanmaken"}
        </button>
      </form>
    </Kader>
  );
};

export default Registreren;

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/config";
import { supabase } from "@/integrations/supabase/client";
import { ALGEMENE_FOUT, EMAIL_RE, TE_VAAK, isTeVaak, kaart, schoon, useSessie, veiligDoel } from "@/lib/account";

const Inloggen = () => {
  const [params] = useSearchParams();
  const doel = veiligDoel(params.get("na"));
  const navigate = useNavigate();
  const sessie = useSessie();
  const [email, setEmail] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const turnstile = useRef<TurnstileHandle>(null);

  useEffect(() => {
    if (sessie) navigate(doel, { replace: true });
  }, [sessie, doel, navigate]);

  const logIn = async (e: FormEvent) => {
    e.preventDefault();
    const adres = schoon(email);
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    if (!wachtwoord) return setFout("Vul je wachtwoord in.");
    if (TURNSTILE_SITE_KEY && !token) return setFout("Even geduld, de controle tegen spam is nog bezig.");
    setBezig(true);
    setFout("");
    const { error } = await supabase.auth.signInWithPassword({
      email: adres, password: wachtwoord, options: { captchaToken: token ?? undefined },
    });
    setBezig(false);
    turnstile.current?.reset();
    if (!error) return; // de sessie-hook stuurt door
    if (isTeVaak(error)) return setFout(TE_VAAK);
    if (error.code === "email_not_confirmed") return setFout("Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.");
    if (error.code === "invalid_credentials") return setFout("E-mailadres of wachtwoord klopt niet.");
    setFout(ALGEMENE_FOUT);
  };

  return (
    <Kader titel="Inloggen">
      <form onSubmit={logIn} noValidate className={`${kaart} flex flex-col gap-4`}>
        <Veld id="i-email" label="E-mailadres">
          <input id="i-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="invoer" />
        </Veld>
        <Veld id="i-wachtwoord" label="Wachtwoord">
          <input id="i-wachtwoord" type="password" autoComplete="current-password" value={wachtwoord} onChange={(e) => setWachtwoord(e.target.value)} className="invoer" />
        </Veld>
        {TURNSTILE_SITE_KEY && (
          <Turnstile ref={turnstile} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setFout("De controle tegen spam lukte niet. Ververs de pagina.")} />
        )}
        <Melding fout={fout} />
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Even geduld…" : "Inloggen"}
        </button>
        <div className="flex flex-wrap gap-x-6">
          <Link to="/wachtwoord-vergeten" className="inline-flex min-h-[44px] items-center font-semibold">Wachtwoord vergeten?</Link>
          <Link to={`/registreren?na=${encodeURIComponent(doel)}`} className="inline-flex min-h-[44px] items-center font-semibold">Nog geen account? Maak er een aan</Link>
        </div>
      </form>
    </Kader>
  );
};

export default Inloggen;

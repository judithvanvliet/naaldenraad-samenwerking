import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { TURNSTILE_SITE_KEY } from "@/lib/config";
import { supabase } from "@/integrations/supabase/client";
import { EMAIL_RE, TE_VAAK, isTeVaak, kaart, schoon } from "@/lib/account";

const WachtwoordVergeten = () => {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const [klaar, setKlaar] = useState(false);
  const turnstile = useRef<TurnstileHandle>(null);

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    const adres = schoon(email);
    if (!EMAIL_RE.test(adres)) return setFout("Vul een geldig e-mailadres in.");
    if (TURNSTILE_SITE_KEY && !token) return setFout("Even geduld, de controle tegen spam is nog bezig.");
    setBezig(true);
    setFout("");
    const { error } = await supabase.auth.resetPasswordForEmail(adres, {
      redirectTo: `${window.location.origin}/wachtwoord-nieuw`,
      captchaToken: token ?? undefined,
    });
    setBezig(false);
    turnstile.current?.reset();
    // Altijd hetzelfde antwoord, of het adres nu bestaat of niet. Alleen bij te veel pogingen zeggen we iets anders.
    if (isTeVaak(error)) return setFout(TE_VAAK);
    setKlaar(true);
  };

  return (
    <Kader titel="Wachtwoord vergeten">
      {klaar ? (
        <div role="status" className={`${kaart} flex flex-col gap-3`}>
          <h2 className="kop-h2">Kijk in je mailbox</h2>
          <p className="m-0">Als er een account bij dit adres hoort, staat er nu een mail met een link om een nieuw wachtwoord te kiezen. Open de link op dit apparaat.</p>
          <Link to="/inloggen" className="inline-flex min-h-[44px] items-center font-semibold">Terug naar inloggen</Link>
        </div>
      ) : (
        <form onSubmit={verstuur} noValidate className={`${kaart} flex flex-col gap-4`}>
          <p className="m-0 text-gedempt">Vul je e-mailadres in. Je krijgt een link waarmee je een nieuw wachtwoord kiest.</p>
          <Veld id="v-email" label="E-mailadres">
            <input id="v-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="invoer" />
          </Veld>
          {TURNSTILE_SITE_KEY && (
            <Turnstile ref={turnstile} siteKey={TURNSTILE_SITE_KEY} onToken={setToken} onFout={() => setFout("De controle tegen spam lukte niet. Ververs de pagina.")} />
          )}
          <Melding fout={fout} />
          <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
            {bezig ? "Even geduld…" : "Stuur de link"}
          </button>
        </form>
      )}
    </Kader>
  );
};

export default WachtwoordVergeten;

import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import { supabase } from "@/integrations/supabase/client";
import { MIN_WACHTWOORD, TE_VAAK, controleerWachtwoord, isTeVaak, kaart, useSessie } from "@/lib/account";

/** Hier komt de link uit de mail "wachtwoord vergeten" uit. Supabase zet dan een tijdelijke sessie. */
const WachtwoordNieuw = () => {
  const sessie = useSessie();
  const navigate = useNavigate();
  const [nieuw, setNieuw] = useState("");
  const [herhaal, setHerhaal] = useState("");
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout("");
    const wwFout = await controleerWachtwoord(nieuw, herhaal);
    if (wwFout) {
      setBezig(false);
      return setFout(wwFout);
    }
    const { error } = await supabase.auth.updateUser({ password: nieuw });
    setBezig(false);
    if (!error) return navigate("/account?wachtwoord=1", { replace: true });
    if (isTeVaak(error)) return setFout(TE_VAAK);
    if (error.code === "same_password") return setFout("Kies een ander wachtwoord dan je vorige.");
    setFout("Opslaan lukte niet. Vraag een nieuwe link aan en probeer het nog eens.");
  };

  if (sessie === undefined) return <Kader titel="Nieuw wachtwoord"><p className="m-0">Laden…</p></Kader>;

  if (!sessie) {
    return (
      <Kader titel="Nieuw wachtwoord">
        <div role="alert" className={`${kaart} flex flex-col gap-3`}>
          <p className="m-0">Deze link is verlopen of al gebruikt.</p>
          <Link to="/wachtwoord-vergeten" className="inline-flex min-h-[44px] items-center font-semibold">Vraag een nieuwe link aan</Link>
        </div>
      </Kader>
    );
  }

  return (
    <Kader titel="Nieuw wachtwoord">
      <form onSubmit={opslaan} noValidate className={`${kaart} flex flex-col gap-4`}>
        <Veld id="n-wachtwoord" label="Nieuw wachtwoord" uitleg={`Minstens ${MIN_WACHTWOORD} tekens. Een zin van een paar woorden werkt goed.`}>
          <input id="n-wachtwoord" type="password" autoComplete="new-password" value={nieuw} onChange={(e) => setNieuw(e.target.value)} className="invoer" aria-describedby="n-wachtwoord-uitleg" />
        </Veld>
        <Veld id="n-herhaal" label="Herhaal wachtwoord">
          <input id="n-herhaal" type="password" autoComplete="new-password" value={herhaal} onChange={(e) => setHerhaal(e.target.value)} className="invoer" />
        </Veld>
        <Melding fout={fout} />
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Even geduld…" : "Opslaan"}
        </button>
      </form>
    </Kader>
  );
};

export default WachtwoordNieuw;

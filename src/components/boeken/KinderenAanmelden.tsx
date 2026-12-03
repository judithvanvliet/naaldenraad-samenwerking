import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { kaart, knopPrimair, knopSecundair } from "@/components/boeken/Kader";
import { supabase } from "@/integrations/supabase/client";
import { useSessie, type Kind } from "@/lib/account";
import {
  BoekFout,
  boekGratisKinderen,
  dagEnTijd,
  haalKinderaanmeldingen,
  tijdvak,
  type Kinderaanmelding,
  type Lesmoment,
} from "@/lib/boeken";

/** Namen netjes achter elkaar: "Lotte", "Lotte en Sem". */
export const namen = (lijst: string[]) =>
  lijst.length <= 1 ? (lijst[0] ?? "") : `${lijst.slice(0, -1).join(", ")} en ${lijst[lijst.length - 1]}`;

/**
 * Een gratis kinderles: de ouder logt in en kiest welke kinderen meedoen. Geen betaling.
 * Het maximum per ouder en het aantal vrije plekken bewaakt de database; het scherm helpt alleen.
 */
const KinderenAanmelden = ({
  les,
  max,
  onKlaar,
  onSluit,
}: {
  les: Lesmoment;
  max: number;
  onKlaar: (melding: string) => void;
  onSluit: () => void;
}) => {
  const sessie = useSessie();
  const [kinderen, setKinderen] = useState<Kind[] | null>(null);
  const [al, setAl] = useState<Kinderaanmelding[]>([]);
  const [gekozen, setGekozen] = useState<string[]>([]);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const terug = "/boeken";

  useEffect(() => {
    if (!sessie) return;
    let actief = true;
    (async () => {
      const { data, error } = await supabase.from("kinderen").select("id, voornaam").eq("ouder_id", sessie.user.id).order("aangemaakt_op");
      if (!actief) return;
      if (error) return setFout("Je kinderen laden niet. Probeer het zo nog een keer.");
      setKinderen((data as Kind[]) ?? []);
      try {
        const lijst = await haalKinderaanmeldingen(sessie.access_token);
        if (actief) setAl(lijst.filter((a) => a.lesmoment_id === les.id));
      } catch {
        /* zonder overzicht kan aanmelden nog steeds; de database houdt dubbel aanmelden tegen */
      }
    })();
    return () => {
      actief = false;
    };
  }, [sessie, les.id]);

  const alAangemeld = new Set(al.map((a) => a.kind_id));
  const ruimte = Math.max(0, Math.min(max - al.length, les.vrij));

  const wissel = (id: string) =>
    setGekozen((g) => (g.includes(id) ? g.filter((x) => x !== id) : g.length < ruimte ? [...g, id] : g));

  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    if (!sessie) return;
    if (gekozen.length === 0) return setFout("Kies minstens één kind.");
    setBezig(true);
    setFout("");
    try {
      await boekGratisKinderen(sessie.access_token, les.id, gekozen);
      const wie = (kinderen ?? []).filter((k) => gekozen.includes(k.id)).map((k) => k.voornaam);
      onKlaar(`${namen(wie)} ${wie.length === 1 ? "staat" : "staan"} erbij voor ${les.les}, ${dagEnTijd(les.begint_op)}.`);
    } catch (err) {
      setBezig(false);
      setFout(err instanceof BoekFout ? err.message : "Aanmelden lukte niet. Probeer het zo nog een keer.");
    }
  };

  const kop = (
    <>
      <h2 id="kinderen-kop" className="kop-h2">Kinderen aanmelden</h2>
      <p className="m-0">
        <strong>{les.les}</strong>, {dagEnTijd(les.begint_op)} ({tijdvak(les.begint_op, les.duur_minuten)}). Deze workshop is gratis.
        Je kunt hooguit {max === 1 ? "één kind" : `${max} kinderen`} aanmelden.
      </p>
    </>
  );

  if (sessie === undefined) {
    return <section className={kaart} aria-labelledby="kinderen-kop">{kop}<p className="m-0">Laden…</p></section>;
  }

  if (sessie === null) {
    return (
      <section className={`${kaart} flex flex-col gap-4 border-2 border-magenta`} aria-labelledby="kinderen-kop">
        {kop}
        <p className="m-0">Je meldt je kind aan met je account. Daarin staat alleen de voornaam van je kind.</p>
        <div className="flex flex-wrap gap-3">
          <Link to={`/inloggen?na=${encodeURIComponent(terug)}`} className={knopPrimair}>Inloggen</Link>
          <Link to={`/registreren?na=${encodeURIComponent(terug)}`} className={knopSecundair}>Account aanmaken</Link>
          <button type="button" onClick={onSluit} className={knopSecundair}>Terug</button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={verstuur} noValidate className={`${kaart} flex flex-col gap-4 border-2 border-magenta`} aria-labelledby="kinderen-kop">
      {kop}
      {kinderen === null && !fout && <p className="m-0">Laden…</p>}
      {kinderen && kinderen.length === 0 && (
        <p className="m-0">
          Voeg eerst je kind toe op <Link to="/account">Mijn account</Link>. Daarna kun je het hier aanmelden.
        </p>
      )}
      {kinderen && kinderen.length > 0 && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 font-bold">Wie doet er mee?</legend>
          {kinderen.map((k) => {
            const staatErbij = alAangemeld.has(k.id);
            const aan = gekozen.includes(k.id);
            const uit = staatErbij || (!aan && gekozen.length >= ruimte);
            return (
              <label key={k.id} className="flex min-h-[44px] items-center gap-3 rounded-xl border border-roze px-4 py-2">
                <input type="checkbox" checked={staatErbij || aan} disabled={uit} onChange={() => wissel(k.id)} className="h-5 w-5" />
                <span className="font-semibold">{k.voornaam}</span>
                {staatErbij && <span className="text-gedempt">staat er al bij</span>}
              </label>
            );
          })}
          {ruimte === 0 && (
            <p className="m-0 text-gedempt">
              {les.vrij === 0 ? "Deze workshop is vol." : `Je hebt al ${al.length === 1 ? "één kind" : `${al.length} kinderen`} aangemeld. Meer kan niet.`}
            </p>
          )}
        </fieldset>
      )}
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        {kinderen && kinderen.length > 0 && ruimte > 0 && (
          <button type="submit" disabled={bezig} className={knopPrimair}>{bezig ? "Even geduld…" : "Aanmelden"}</button>
        )}
        <button type="button" onClick={onSluit} className={knopSecundair}>Terug</button>
      </div>
    </form>
  );
};

export default KinderenAanmelden;

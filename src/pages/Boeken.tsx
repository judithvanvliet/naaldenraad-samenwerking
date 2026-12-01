import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import Kader, { Melding, Veld } from "@/components/account/Kader";
import { supabase } from "@/integrations/supabase/client";
import { ALGEMENE_FOUT, kaart, knopSecundair, useSessie, type Kind } from "@/lib/account";
import {
  BoekFout, LESLOCATIE, VASTHOUDEN_MINUTEN, boek, datum, haalAanbod, tijdvak, type Lesmoment,
} from "@/lib/boekmodule";

type Vast = { kinderen: string[]; tot: number };

/** Resterende tijd als "12:34". */
function useAftellen(tot: number | null): string | null {
  const [nu, setNu] = useState(Date.now());
  useEffect(() => {
    if (!tot) return;
    const t = window.setInterval(() => setNu(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [tot]);
  if (!tot) return null;
  const s = Math.max(0, Math.floor((tot - nu) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const LesKop = ({ m }: { m: Lesmoment }) => (
  <div className={`${kaart} flex flex-col gap-1`}>
    <h2 className="kop-h2">{m.les}</h2>
    <p className="m-0 font-semibold">{datum(m.begint_op)}, {tijdvak(m.begint_op, m.duur_minuten)}</p>
    <p className="m-0">{LESLOCATIE}</p>
    {m.toelichting && <p className="m-0 text-gedempt">{m.toelichting}</p>}
    <p className="m-0 text-gedempt">{m.vrij === 0 ? "Deze les is vol." : m.vrij === 1 ? "Nog 1 plek vrij." : `Nog ${m.vrij} plekken vrij.`}</p>
  </div>
);

const Boeken = () => {
  const { id = "" } = useParams();
  const sessie = useSessie();
  const [les, setLes] = useState<Lesmoment | null | undefined>(undefined);
  const [alleKinderen, setAlleKinderen] = useState<Kind[]>([]);
  const [bevestigd, setBevestigd] = useState<string[]>([]);
  const [gekozen, setGekozen] = useState<string[]>([]);
  const [nieuwKind, setNieuwKind] = useState("");
  const [vast, setVast] = useState<Vast | null>(null);
  const [klaar, setKlaar] = useState<string[] | null>(null);
  const [heeftProfiel, setHeeftProfiel] = useState(true);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const aftellen = useAftellen(vast?.tot ?? null);
  const doel = `/boeken/${id}`;
  // Kinderen die al bevestigd zijn, kun je niet nog eens kiezen.
  const kinderen = alleKinderen.filter((k) => !bevestigd.includes(k.id));
  const naamVan = (kindId: string) => alleKinderen.find((k) => k.id === kindId)?.voornaam ?? "";

  const laadLes = useCallback(async () => {
    try {
      const aanbod = await haalAanbod();
      setLes(aanbod.find((m) => m.id === id) ?? null);
    } catch {
      setFout(ALGEMENE_FOUT);
    }
  }, [id]);

  const laadEigen = useCallback(async () => {
    if (!sessie) return;
    const [k, b, p] = await Promise.all([
      supabase.from("kinderen").select("id, voornaam").eq("ouder_id", sessie.user.id).order("aangemaakt_op"),
      supabase.from("boekingen").select("kind_id, status, vastgehouden_tot").eq("lesmoment_id", id).eq("ouder_id", sessie.user.id)
        .in("status", ["vastgehouden", "bevestigd"]),
      supabase.from("profielen").select("id").eq("id", sessie.user.id).maybeSingle(),
    ]);
    if (k.error || b.error || p.error) return setFout(ALGEMENE_FOUT);
    setHeeftProfiel(!!p.data);
    setAlleKinderen((k.data as Kind[]) ?? []);
    const rijen = (b.data ?? []) as { kind_id: string | null; status: string; vastgehouden_tot: string | null }[];
    const lopend = rijen.filter((r) => r.status === "vastgehouden" && r.vastgehouden_tot && new Date(r.vastgehouden_tot).getTime() > Date.now());
    if (lopend.length) setVast({ kinderen: lopend.map((r) => r.kind_id ?? ""), tot: new Date(lopend[0].vastgehouden_tot!).getTime() });
    setBevestigd(rijen.filter((r) => r.status === "bevestigd").map((r) => r.kind_id ?? ""));
  }, [sessie, id]);

  useEffect(() => { laadLes(); }, [laadLes]);
  useEffect(() => { laadEigen(); }, [laadEigen]);

  // Is de tijd om, dan is de plek niet meer van jou.
  useEffect(() => {
    if (vast && aftellen === "0:00") {
      setVast(null);
      setFout(`De ${VASTHOUDEN_MINUTEN} minuten zijn voorbij en de plek is weer vrijgegeven. Kies opnieuw.`);
      laadLes();
    }
  }, [aftellen, vast, laadLes]);

  const kindToevoegen = async (e: FormEvent) => {
    e.preventDefault();
    const voornaam = nieuwKind.trim();
    if (!voornaam) return setFout("Vul de voornaam van je kind in.");
    setFout("");
    const { data, error } = await supabase.from("kinderen").insert({ voornaam }).select("id, voornaam").single();
    if (error || !data) return setFout(error?.code === "23514" ? "Je kunt maximaal 8 kinderen toevoegen." : ALGEMENE_FOUT);
    setAlleKinderen((ks) => [...ks, data as Kind]);
    setGekozen((g) => [...g, (data as Kind).id]);
    setNieuwKind("");
  };

  const handel = async (actie: "vasthouden" | "bevestigen" | "loslaten") => {
    if (!les) return;
    setBezig(true);
    setFout("");
    try {
      if (actie === "vasthouden") {
        if (les.doelgroep === "kinderen" && gekozen.length === 0) throw new BoekFout("kind_nodig", "Kies welk kind je aanmeldt.");
        const r = await boek("vasthouden", les.id, les.doelgroep === "kinderen" ? gekozen : undefined);
        setVast({ kinderen: gekozen, tot: new Date(String(r.vastgehouden_tot)).getTime() });
      } else if (actie === "bevestigen") {
        await boek("bevestigen", les.id);
        setKlaar(vast?.kinderen ?? []);
        setVast(null);
      } else {
        await boek("loslaten", les.id);
        setVast(null);
      }
      await laadLes();
    } catch (e) {
      setFout(e instanceof BoekFout ? e.message : ALGEMENE_FOUT);
      if (e instanceof BoekFout && e.code === "niets_vastgehouden") setVast(null);
      await laadLes();
    } finally {
      setBezig(false);
    }
  };

  if (les === undefined || sessie === undefined) return <Kader titel="Aanmelden"><p className="m-0">{fout || "Laden…"}</p></Kader>;
  if (les === null && !klaar) {
    return (
      <Kader titel="Aanmelden" ingelogd={!!sessie}>
        <p className="m-0">Voor deze les kun je je niet (meer) aanmelden. <Link to="/#lessen" reloadDocument>Bekijk de lessen</Link>.</p>
      </Kader>
    );
  }

  if (klaar) {
    const namen = klaar.map(naamVan).filter(Boolean);
    return (
      <Kader titel="Aangemeld" ingelogd>
        <div role="status" className={`${kaart} flex flex-col gap-3`}>
          <h2 className="kop-h2">Je aanmelding staat</h2>
          <p className="m-0">
            {les ? `${les.les}, ${datum(les.begint_op)}, ${tijdvak(les.begint_op, les.duur_minuten)} bij ${LESLOCATIE}.` : ""}
            {namen.length > 0 && ` Aangemeld: ${namen.join(" en ")}.`}
          </p>
          <p className="m-0">Je aanmeldingen zie je terug in je account. Daar kun je ook afzeggen.</p>
          <Link to="/account" className={`${knopSecundair} self-start`}>Naar mijn account</Link>
        </div>
      </Kader>
    );
  }

  const m = les!;
  if (!sessie) {
    return (
      <Kader titel="Aanmelden">
        <LesKop m={m} />
        <div className={`${kaart} flex flex-col gap-3`}>
          <p className="m-0">Om je aan te melden heb je een account nodig. Daarin zie je later ook je aanmeldingen terug.</p>
          <div className="flex flex-wrap gap-3">
            <Link to={`/registreren?na=${encodeURIComponent(doel)}`} className="knop-primair">Account aanmaken</Link>
            <Link to={`/inloggen?na=${encodeURIComponent(doel)}`} className={knopSecundair}>Inloggen</Link>
          </div>
        </div>
      </Kader>
    );
  }

  if (!heeftProfiel) {
    return (
      <Kader titel="Aanmelden" ingelogd>
        <p className="m-0">Bij dit account horen geen oudergegevens, dus aanmelden kan hier niet.</p>
      </Kader>
    );
  }

  return (
    <Kader titel="Aanmelden" ingelogd>
      <LesKop m={m} />
      {vast ? (
        <div className={`${kaart} flex flex-col gap-4`}>
          <h2 className="kop-h2">Bevestig je aanmelding</h2>
          <p className="m-0">
            We houden {vast.kinderen.length > 1 ? `${vast.kinderen.length} plekken` : "de plek"} voor je vast
            {m.doelgroep === "kinderen" && ` (${vast.kinderen.map(naamVan).filter(Boolean).join(" en ")})`}.
            Bevestig binnen <span className="font-bold" aria-live="off">{aftellen}</span> minuten, anders {vast.kinderen.length > 1 ? "komen de plekken" : "komt de plek"} weer vrij.
          </p>
          <Melding fout={fout} />
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={bezig} onClick={() => handel("bevestigen")} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
              {bezig ? "Even geduld…" : "Aanmelding bevestigen"}
            </button>
            <button type="button" disabled={bezig} onClick={() => handel("loslaten")} className={knopSecundair}>Annuleren</button>
          </div>
        </div>
      ) : (
        <div className={`${kaart} flex flex-col gap-4`}>
          {m.doelgroep === "kinderen" ? (
            <>
              <h2 className="kop-h2">Wie meld je aan?</h2>
              {bevestigd.length > 0 && (
                <p className="m-0 text-gedempt">Al aangemeld voor deze les: {bevestigd.map(naamVan).filter(Boolean).join(" en ")}.</p>
              )}
              {kinderen.length > 0 && (
                <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
                  <legend className="sr-only">Kies je kinderen</legend>
                  {kinderen.map((k) => (
                    <label key={k.id} className="flex min-h-[44px] items-center gap-3">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={gekozen.includes(k.id)}
                        onChange={(e) => setGekozen((g) => (e.target.checked ? [...g, k.id] : g.filter((x) => x !== k.id)))}
                      />
                      <span className="font-semibold">{k.voornaam}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              <form onSubmit={kindToevoegen} noValidate className="flex flex-wrap items-end gap-3">
                <Veld id="b-kind" label={kinderen.length ? "Nog een kind toevoegen" : "Voornaam van je kind"}>
                  <input id="b-kind" value={nieuwKind} onChange={(e) => setNieuwKind(e.target.value)} className="invoer" maxLength={40} autoComplete="off" />
                </Veld>
                <button type="submit" className={knopSecundair}>Toevoegen</button>
              </form>
            </>
          ) : (
            <p className="m-0">Je meldt jezelf aan voor deze les.</p>
          )}
          <Melding fout={fout} />
          <button type="button" disabled={bezig || m.vrij === 0} onClick={() => handel("vasthouden")} className="knop-primair cursor-pointer self-start border-0 disabled:opacity-70">
            {bezig ? "Even geduld…" : m.doelgroep === "kinderen" && gekozen.length > 1 ? `${gekozen.length} plekken vasthouden` : "Plek vasthouden"}
          </button>
          <p className="m-0 text-[0.9375rem] text-gedempt">Daarna heb je {VASTHOUDEN_MINUTEN} minuten om je aanmelding te bevestigen.</p>
        </div>
      )}
    </Kader>
  );
};

export default Boeken;

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FOTO_BUCKET, MAX_ALT, fotoUrl } from "@/lib/lesblokken";
import { MAX_FOTOS } from "@/lib/sitefotos";
import { FotoFout, verkleinFoto } from "@/lib/foto";
import { cn } from "@/lib/utils";

type Rij = {
  id: string;
  foto_pad: string;
  foto_alt: string;
  foto_toestemming_op: string;
  zichtbaar: boolean;
  volgorde: number;
};

const KOLOMMEN = "id, foto_pad, foto_alt, foto_toestemming_op, zichtbaar, volgorde";
const ALGEMENE_FOUT = "Er ging iets mis. Probeer het later opnieuw.";
const TOESTEMMING =
  "Er staan geen herkenbare personen op deze foto, of ik heb hun schriftelijke toestemming (bij kinderen onder 16 jaar van de ouders).";
const NIET_GEWIST = "maar de oude foto kon niet worden gewist en staat mogelijk nog online. Laat dit John direct weten.";

const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-aubergine";
const knopGevaar =
  "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border-[1.5px] border-fout bg-white px-4 font-semibold text-fout hover:bg-fout hover:text-white";

function meldingVoor(code: string | undefined, bericht: string | undefined): string {
  if (code === "23505" && bericht?.includes("volgorde")) return "Er veranderde tegelijk iets aan de volgorde. Herlaad de pagina en probeer het opnieuw.";
  if (code === "23514" && bericht?.includes("maximaal 12")) return `Er kunnen maximaal ${MAX_FOTOS} foto's op de site.`;
  if (code === "23514") return "Controleer de beschrijving van de foto.";
  return ALGEMENE_FOUT;
}

async function wisFoto(pad: string | null): Promise<boolean> {
  if (!pad) return true;
  const { data, error } = await supabase.storage.from(FOTO_BUCKET).remove([pad]);
  return !error && data?.length === 1;
}

/** Hoe de site de foto's toont, zodat Judith weet wat er gebeurt als ze er een toevoegt. */
function opmaakUitleg(aantal: number): string {
  if (aantal === 0) return "Er staan nu geen foto's aan: de fotostrook is niet te zien op de site.";
  if (aantal === 1) return "1 foto aan: die staat breed op de site.";
  if (aantal <= 3) return `${aantal} foto's aan: die staan naast elkaar op de site.`;
  return `${aantal} foto's aan: die staan in een carrousel waar bezoekers doorheen kunnen bladeren.`;
}

type FormProps = {
  foto: Rij | null; // null = nieuwe foto
  volgendeVolgorde: number;
  onKlaar: (melding: string) => void;
  onAnnuleer: () => void;
};

const FotoFormulier = ({ foto, volgendeVolgorde, onKlaar, onAnnuleer }: FormProps) => {
  const [alt, setAlt] = useState(foto?.foto_alt ?? "");
  const [nieuweFoto, setNieuweFoto] = useState<File | null>(null);
  const [voorbeeld, setVoorbeeld] = useState<string | null>(null);
  const [toestemming, setToestemming] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const kiesRef = useRef<HTMLInputElement>(null);

  useEffect(() => kiesRef.current?.focus(), []);
  useEffect(() => () => { if (voorbeeld) URL.revokeObjectURL(voorbeeld); }, [voorbeeld]);

  const kiesFoto = (f: File | null) => {
    setFout("");
    setNieuweFoto(f);
    setToestemming(false);
    setVoorbeeld(f ? URL.createObjectURL(f) : null);
  };

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (bezig) return;
    const a = alt.trim();
    if (!foto && !nieuweFoto) return setFout("Kies eerst een foto.");
    if (!a) return setFout("Beschrijf in een paar woorden wat er op de foto staat.");
    if (nieuweFoto && !toestemming) return setFout("Vink aan dat je toestemming hebt voor deze foto.");

    setBezig(true);
    setFout("");
    let geuploadPad: string | null = null;
    let opgeslagen = false;
    try {
      if (nieuweFoto) {
        const { blob, extensie } = await verkleinFoto(nieuweFoto);
        geuploadPad = `${crypto.randomUUID()}.${extensie}`;
        const { error } = await supabase.storage
          .from(FOTO_BUCKET)
          .upload(geuploadPad, blob, { contentType: blob.type, upsert: false, cacheControl: "300" });
        if (error) {
          geuploadPad = null;
          setFout("Het uploaden van de foto lukte niet. Probeer een andere of kleinere foto.");
          return;
        }
      }

      const oudPad = foto?.foto_pad ?? null;
      const velden = {
        foto_pad: geuploadPad ?? oudPad!,
        foto_alt: a,
        foto_toestemming_op: geuploadPad ? new Date().toISOString() : foto!.foto_toestemming_op,
      };
      const { error } = foto
        ? await supabase.from("sitefotos").update(velden).eq("id", foto.id).select("id").single()
        : await supabase.from("sitefotos").insert({ ...velden, zichtbaar: true, volgorde: volgendeVolgorde }).select("id").single();

      if (error) {
        if (geuploadPad) await wisFoto(geuploadPad);
        setFout(meldingVoor(error.code, error.message));
        return;
      }
      opgeslagen = true;

      const oudeWeg = geuploadPad && oudPad ? await wisFoto(oudPad) : true;
      const wat = foto ? (geuploadPad ? "De foto is vervangen" : "De beschrijving is opgeslagen") : "De foto is toegevoegd";
      onKlaar(oudeWeg ? `${wat}.` : `${wat}, ${NIET_GEWIST}`);
    } catch (err) {
      if (geuploadPad && !opgeslagen) await wisFoto(geuploadPad);
      setFout(err instanceof FotoFout ? err.message : ALGEMENE_FOUT);
    } finally {
      setBezig(false);
    }
  };

  const id = foto?.id ?? "nieuw";
  const toon = voorbeeld ?? (foto ? fotoUrl(foto.foto_pad) : null);
  return (
    <form onSubmit={opslaan} noValidate className="flex flex-col gap-4 rounded-2xl border-2 border-magenta p-4 sm:p-5">
      <h3 className="m-0 text-lg font-bold text-aubergine">{foto ? "Foto bewerken" : "Nieuwe foto"}</h3>

      {toon && <img src={toon} alt="" className="block aspect-[3/2] w-full max-w-[320px] rounded-xl object-cover" />}
      <label className={cn(knopSecundair, "relative self-start focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-magenta")}>
        {toon ? "Andere foto kiezen" : "Foto kiezen"}
        <input
          ref={kiesRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => kiesFoto(e.target.files?.[0] ?? null)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>

      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor={`fotoalt-${id}`} className="font-bold">Wat staat er op de foto?</label>
        <input id={`fotoalt-${id}`} type="text" maxLength={MAX_ALT} value={alt} onChange={(e) => setAlt(e.target.value)} className="invoer" />
        <span className="text-sm text-gedempt">Voor wie de foto niet kan zien, bijvoorbeeld "Een rol stof op de naaitafel".</span>
      </div>

      {nieuweFoto && (
        <div className="flex items-start gap-3 text-[0.9375rem]">
          <input
            id={`fototoestemming-${id}`}
            type="checkbox"
            checked={toestemming}
            onChange={(e) => setToestemming(e.target.checked)}
            className="mt-[0.15rem] h-[22px] w-[22px] flex-none cursor-pointer accent-magenta"
          />
          <label htmlFor={`fototoestemming-${id}`} className="cursor-pointer">{TOESTEMMING}</label>
        </div>
      )}

      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Bezig met opslaan…" : "Opslaan"}
        </button>
        <button type="button" onClick={onAnnuleer} disabled={bezig} className={knopSecundair}>Annuleren</button>
      </div>
    </form>
  );
};

const FotosBeheer = () => {
  const [rijen, setRijen] = useState<Rij[] | null>(null);
  const [bewerk, setBewerk] = useState<string | null>(null); // id of "nieuw"
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);

  const laad = useCallback(async () => {
    const { data, error } = await supabase.from("sitefotos").select(KOLOMMEN).order("volgorde", { ascending: true });
    if (error) {
      setFout(ALGEMENE_FOUT);
      return;
    }
    setFout("");
    setRijen((data ?? []) as Rij[]);
  }, []);

  useEffect(() => {
    laad();
  }, [laad]);

  const actie = async (fn: () => PromiseLike<{ error: { code?: string; message?: string } | null }>, gelukt: string) => {
    if (bezig) return;
    setBezig(true);
    setMelding("");
    setFout("");
    const { error } = await fn();
    setBezig(false);
    if (error) {
      setFout(meldingVoor(error.code, error.message));
      return;
    }
    setMelding(gelukt);
    await laad();
  };

  const wisselZichtbaar = (r: Rij, nr: number) =>
    actie(
      () => supabase.from("sitefotos").update({ zichtbaar: !r.zichtbaar }).eq("id", r.id),
      r.zichtbaar ? `Foto ${nr} staat nu uit en is niet meer te zien op de site.` : `Foto ${nr} staat nu aan op de site.`,
    );

  const verplaats = (i: number, richting: -1 | 1) => {
    if (!rijen) return;
    const a = rijen[i];
    const b = rijen[i + richting];
    if (!a || !b) return;
    actie(() => supabase.rpc("wissel_sitefotos", { a: a.id, b: b.id }), `De foto is verplaatst.`);
  };

  const verwijder = async (r: Rij, nr: number) => {
    let fotoWeg = true;
    if (!window.confirm(`Foto ${nr} ("${r.foto_alt}") definitief verwijderen? Dit kan niet ongedaan worden gemaakt.\n\nTip: wil je hem later misschien weer gebruiken? Zet hem dan liever uit.`)) return;
    await actie(async () => {
      const res = await supabase.from("sitefotos").delete().eq("id", r.id).select("id");
      if (res.error) return res;
      if (!res.data?.length) return { error: { code: "geen" } };
      fotoWeg = await wisFoto(r.foto_pad);
      return { error: null };
    }, `Foto ${nr} is verwijderd.`);
    if (!fotoWeg) setMelding(`Foto ${nr} is verwijderd, ${NIET_GEWIST}`);
  };

  const klaar = async (m: string) => {
    setBewerk(null);
    setMelding(m);
    await laad();
  };

  const vol = (rijen?.length ?? 0) >= MAX_FOTOS;
  const volgendeVolgorde = Math.min(1000, Math.max(0, ...(rijen ?? []).map((r) => r.volgorde)) + 1);
  const aantalAan = (rijen ?? []).filter((r) => r.zichtbaar).length;

  return (
    <div className={`${kaart} flex flex-col gap-5`}>
      <div className="flex flex-col gap-2">
        <h2 className="kop-h2">Foto's op de site</h2>
        <p className="m-0 text-gedempt">
          Deze foto's staan onder de lessen. De site past de opmaak zelf aan: 1 foto breed, 2 of 3 naast elkaar, vanaf 4
          een carrousel. Maximaal {MAX_FOTOS} foto's.
        </p>
        {rijen !== null && <p className="m-0 font-semibold text-aubergine">{opmaakUitleg(aantalAan)}</p>}
        <p className="m-0 text-sm text-gedempt">
          Let op: een foto die uit staat, is via een directe link nog te bekijken. Moet een foto echt offline (bijvoorbeeld
          omdat iemand de toestemming intrekt)? Verwijder hem dan.
        </p>
      </div>

      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {rijen === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}

      {rijen !== null && (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rijen.map((r, i) =>
            bewerk === r.id ? (
              <li key={r.id}>
                <FotoFormulier foto={r} volgendeVolgorde={volgendeVolgorde} onKlaar={klaar} onAnnuleer={() => setBewerk(null)} />
              </li>
            ) : (
              <li key={r.id} className={cn("flex flex-col gap-3 rounded-2xl border p-4", r.zichtbaar ? "border-roze" : "border-dashed border-oudroze bg-creme")}>
                <div className="flex gap-4">
                  <img src={fotoUrl(r.foto_pad)} alt="" className={cn("h-20 w-[120px] flex-none rounded-lg object-cover", !r.zichtbaar && "opacity-60")} />
                  <div className="min-w-0 flex-1">
                    <p className="m-0 font-bold">
                      Foto {i + 1}{" "}
                      <span className={cn("ml-1 rounded-full px-2 py-[0.1rem] text-sm font-semibold", r.zichtbaar ? "bg-magenta text-white" : "bg-white text-gedempt")}>
                        {r.zichtbaar ? "staat aan" : "staat uit"}
                      </span>
                    </p>
                    <p className="m-0 line-clamp-2 text-sm text-gedempt">{r.foto_alt}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={bezig} onClick={() => wisselZichtbaar(r, i + 1)} className={knopSecundair}>
                    {r.zichtbaar ? "Uitzetten" : "Aanzetten"}
                  </button>
                  <button type="button" disabled={bezig || bewerk !== null} onClick={() => { setMelding(""); setBewerk(r.id); }} className={knopSecundair}>
                    Wijzigen
                  </button>
                  <button type="button" disabled={bezig || i === 0} onClick={() => verplaats(i, -1)} aria-label={`Foto ${i + 1} naar voren`} className={knopSecundair}>↑</button>
                  <button type="button" disabled={bezig || i === rijen.length - 1} onClick={() => verplaats(i, 1)} aria-label={`Foto ${i + 1} naar achteren`} className={knopSecundair}>↓</button>
                  <button type="button" disabled={bezig} onClick={() => verwijder(r, i + 1)} aria-label={`Verwijder foto ${i + 1}`} className={knopGevaar}>
                    Verwijderen
                  </button>
                </div>
              </li>
            ),
          )}
          {bewerk === "nieuw" && (
            <li>
              <FotoFormulier foto={null} volgendeVolgorde={volgendeVolgorde} onKlaar={klaar} onAnnuleer={() => setBewerk(null)} />
            </li>
          )}
        </ul>
      )}

      {rijen !== null && bewerk === null && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={vol || bezig} onClick={() => { setMelding(""); setBewerk("nieuw"); }} className="knop-primair cursor-pointer border-0 disabled:cursor-not-allowed disabled:opacity-60">
            Foto toevoegen
          </button>
          {vol && <span className="text-sm text-gedempt">Het maximum van {MAX_FOTOS} is bereikt. Verwijder eerst een foto.</span>}
        </div>
      )}
    </div>
  );
};

export default FotosBeheer;

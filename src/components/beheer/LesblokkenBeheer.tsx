import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FOTO_BUCKET, MAX_ALT, MAX_BLOKKEN, MAX_TEKST, MAX_TITEL, fotoUrl } from "@/lib/lesblokken";
import { FotoFout, verkleinFoto } from "@/lib/foto";
import { cn } from "@/lib/utils";

type Rij = {
  id: string;
  titel: string;
  tekst: string;
  foto_pad: string | null;
  foto_alt: string | null;
  foto_toestemming_op: string | null;
  zichtbaar: boolean;
  volgorde: number;
};

const KOLOMMEN = "id, titel, tekst, foto_pad, foto_alt, foto_toestemming_op, zichtbaar, volgorde";
const ALGEMENE_FOUT = "Er ging iets mis. Probeer het later opnieuw.";
const TOESTEMMING =
  "Er staan geen herkenbare personen op deze foto, of ik heb hun schriftelijke toestemming (bij kinderen onder 16 jaar van de ouders).";

const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-4 font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-aubergine";
const knopGevaar =
  "inline-flex min-h-[44px] cursor-pointer items-center rounded-full border-[1.5px] border-fout bg-white px-4 font-semibold text-fout hover:bg-fout hover:text-white";

function meldingVoor(code: string | undefined, bericht: string | undefined): string {
  if (code === "23505" && bericht?.includes("volgorde")) return "Er veranderde tegelijk iets aan de volgorde. Herlaad de pagina en probeer het opnieuw.";
  if (code === "23505") return "Er is al een blok met deze titel. Kies een andere titel.";
  if (code === "23514" && bericht?.includes("maximaal 6")) return `Er kunnen maximaal ${MAX_BLOKKEN} blokken op de site.`;
  if (code === "23514") return "Controleer de titel, de tekst en de beschrijving van de foto.";
  return ALGEMENE_FOUT;
}

/** Wist een foto uit de bucket. Alleen true als het bestand echt weg is (remove geeft een lege lijst als niets is gewist). */
async function wisFoto(pad: string | null): Promise<boolean> {
  if (!pad) return true;
  const { data, error } = await supabase.storage.from(FOTO_BUCKET).remove([pad]);
  return !error && data?.length === 1;
}

const NIET_GEWIST = "maar de foto kon niet worden gewist en staat mogelijk nog online. Laat dit John direct weten.";

type FormProps = {
  blok: Rij | null; // null = nieuw blok
  volgendeVolgorde: number;
  onKlaar: (melding: string) => void;
  onAnnuleer: () => void;
};

const BlokFormulier = ({ blok, volgendeVolgorde, onKlaar, onAnnuleer }: FormProps) => {
  const [titel, setTitel] = useState(blok?.titel ?? "");
  const [tekst, setTekst] = useState(blok?.tekst ?? "");
  const [alt, setAlt] = useState(blok?.foto_alt ?? "");
  const [nieuweFoto, setNieuweFoto] = useState<File | null>(null);
  const [voorbeeld, setVoorbeeld] = useState<string | null>(null);
  const [fotoWeg, setFotoWeg] = useState(false);
  const [toestemming, setToestemming] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  const titelRef = useRef<HTMLInputElement>(null);
  const bestandRef = useRef<HTMLInputElement>(null);

  useEffect(() => titelRef.current?.focus(), []);
  useEffect(() => () => { if (voorbeeld) URL.revokeObjectURL(voorbeeld); }, [voorbeeld]);

  const huidigeFoto = !fotoWeg && blok?.foto_pad ? fotoUrl(blok.foto_pad) : null;
  const heeftFoto = !!nieuweFoto || !!huidigeFoto;

  const kiesFoto = (f: File | null) => {
    setFout("");
    setNieuweFoto(f);
    setToestemming(false);
    setVoorbeeld(f ? URL.createObjectURL(f) : null);
    if (f) setFotoWeg(false);
  };

  const haalFotoWeg = () => {
    kiesFoto(null);
    if (bestandRef.current) bestandRef.current.value = "";
    setFotoWeg(true);
  };

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (bezig) return;
    const t = titel.trim();
    const x = tekst.trim();
    const a = alt.trim();
    if (!t) return setFout("Vul een titel in.");
    if (!x) return setFout("Vul een tekst in.");
    if (heeftFoto && !a) return setFout("Beschrijf in een paar woorden wat er op de foto staat.");
    if (nieuweFoto && !toestemming) return setFout("Vink aan dat je toestemming hebt voor deze foto.");

    setBezig(true);
    setFout("");
    let geuploadPad: string | null = null;
    let opgeslagen = false; // na een geslaagde database-update de nieuwe foto nooit meer wissen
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

      const oudPad = blok?.foto_pad ?? null;
      const fotoPad = geuploadPad ?? (fotoWeg ? null : oudPad);
      const velden = {
        titel: t,
        tekst: x,
        foto_pad: fotoPad,
        foto_alt: fotoPad ? a : null,
        foto_toestemming_op: geuploadPad ? new Date().toISOString() : fotoPad ? blok?.foto_toestemming_op ?? null : null,
      };

      const { error } = blok
        ? await supabase.from("lesblokken").update(velden).eq("id", blok.id).select("id").single()
        : await supabase.from("lesblokken").insert({ ...velden, zichtbaar: true, volgorde: volgendeVolgorde }).select("id").single();

      if (error) {
        if (geuploadPad) await wisFoto(geuploadPad); // geen losse foto achterlaten
        setFout(meldingVoor(error.code, error.message));
        return;
      }
      opgeslagen = true;

      // Oude foto echt wissen als die is vervangen of weggehaald.
      const oudeWeg = oudPad && oudPad !== fotoPad ? await wisFoto(oudPad) : true;
      onKlaar(
        oudeWeg
          ? `Blok "${t}" is opgeslagen.`
          : `Blok "${t}" is opgeslagen, ${NIET_GEWIST}`,
      );
    } catch (err) {
      if (geuploadPad && !opgeslagen) await wisFoto(geuploadPad);
      setFout(err instanceof FotoFout ? err.message : ALGEMENE_FOUT);
    } finally {
      setBezig(false);
    }
  };

  const id = blok?.id ?? "nieuw";
  return (
    <form onSubmit={opslaan} noValidate className="flex flex-col gap-4 rounded-2xl border-2 border-magenta p-4 sm:p-5">
      <h3 className="m-0 text-lg font-bold text-aubergine">{blok ? `“${blok.titel}” bewerken` : "Nieuw blok"}</h3>

      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor={`titel-${id}`} className="font-bold">Titel</label>
        <input id={`titel-${id}`} ref={titelRef} type="text" maxLength={MAX_TITEL} value={titel} onChange={(e) => setTitel(e.target.value)} className="invoer" />
        <span className="text-sm text-gedempt">{titel.length} / {MAX_TITEL} tekens · deze titel staat ook bij de vinkjes in het aanmeldformulier</span>
      </div>

      <div className="flex flex-col gap-[0.35rem]">
        <label htmlFor={`tekst-${id}`} className="font-bold">Tekst</label>
        <textarea id={`tekst-${id}`} rows={4} maxLength={MAX_TEKST} value={tekst} onChange={(e) => setTekst(e.target.value)} className="invoer min-h-[120px] py-3" />
        <span className="text-sm text-gedempt">{tekst.length} / {MAX_TEKST} tekens</span>
      </div>

      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 p-0 font-bold">Foto <span className="font-normal text-gedempt">(mag ook zonder)</span></legend>
        {(voorbeeld || huidigeFoto) && (
          <img src={voorbeeld ?? huidigeFoto ?? ""} alt="" className="block aspect-[3/2] w-full max-w-[320px] rounded-xl object-cover" />
        )}
        <div className="flex flex-wrap gap-3">
          <label className={cn(knopSecundair, "relative")}>
            {heeftFoto ? "Andere foto kiezen" : "Foto kiezen"}
            <input
              ref={bestandRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => kiesFoto(e.target.files?.[0] ?? null)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          {heeftFoto && (
            <button type="button" onClick={haalFotoWeg} className={knopSecundair}>Foto weghalen</button>
          )}
        </div>
        {heeftFoto && (
          <div className="flex flex-col gap-[0.35rem]">
            <label htmlFor={`alt-${id}`} className="font-bold">Wat staat er op de foto?</label>
            <input id={`alt-${id}`} type="text" maxLength={MAX_ALT} value={alt} onChange={(e) => setAlt(e.target.value)} className="invoer" />
            <span className="text-sm text-gedempt">Voor wie de foto niet kan zien, bijvoorbeeld "Twee kinderen aan de naaimachine".</span>
          </div>
        )}
        {nieuweFoto && (
          <div className="flex items-start gap-3 text-[0.9375rem]">
            <input
              id={`toestemming-${id}`}
              type="checkbox"
              checked={toestemming}
              onChange={(e) => setToestemming(e.target.checked)}
              className="mt-[0.15rem] h-[22px] w-[22px] flex-none cursor-pointer accent-magenta"
            />
            <label htmlFor={`toestemming-${id}`} className="cursor-pointer">{TOESTEMMING}</label>
          </div>
        )}
      </fieldset>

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

const LesblokkenBeheer = () => {
  const [rijen, setRijen] = useState<Rij[] | null>(null);
  const [bewerk, setBewerk] = useState<string | null>(null); // id of "nieuw"
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);

  const laad = useCallback(async () => {
    const { data, error } = await supabase.from("lesblokken").select(KOLOMMEN).order("volgorde", { ascending: true });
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

  const wisselZichtbaar = (r: Rij) =>
    actie(
      () => supabase.from("lesblokken").update({ zichtbaar: !r.zichtbaar }).eq("id", r.id),
      r.zichtbaar ? `"${r.titel}" staat nu uit en is niet meer te zien op de site.` : `"${r.titel}" staat nu aan op de site.`,
    );

  const verplaats = (i: number, richting: -1 | 1) => {
    if (!rijen) return;
    const a = rijen[i];
    const b = rijen[i + richting];
    if (!a || !b) return;
    actie(() => supabase.rpc("wissel_lesblokken", { a: a.id, b: b.id }), `"${a.titel}" is verplaatst.`);
  };

  const verwijder = async (r: Rij) => {
    let fotoWeg = true;
    if (!window.confirm(`Blok "${r.titel}" definitief verwijderen? Dit kan niet ongedaan worden gemaakt.\n\nTip: wil je het later misschien weer gebruiken? Zet het dan liever uit.`)) return;
    await actie(async () => {
      const res = await supabase.from("lesblokken").delete().eq("id", r.id).select("id");
      if (res.error) return res;
      if (!res.data?.length) return { error: { code: "geen" } };
      fotoWeg = await wisFoto(r.foto_pad);
      return { error: null };
    }, `Blok "${r.titel}" is verwijderd.`);
    if (!fotoWeg) setMelding(`Blok "${r.titel}" is verwijderd, ${NIET_GEWIST}`);
  };

  const klaar = async (m: string) => {
    setBewerk(null);
    setMelding(m);
    await laad();
  };

  const vol = (rijen?.length ?? 0) >= MAX_BLOKKEN;
  const volgendeVolgorde = Math.min(1000, Math.max(0, ...(rijen ?? []).map((r) => r.volgorde)) + 1);

  return (
    <div className={`${kaart} flex flex-col gap-5`}>
      <div className="flex flex-col gap-2">
        <h2 className="kop-h2">Lessen op de site</h2>
        <p className="m-0 text-gedempt">
          Deze blokken staan onder "Wat je kunt verwachten". Wat aan staat, zie je op de site en als vinkje in het aanmeldformulier.
          Maximaal {MAX_BLOKKEN} blokken.
        </p>
        <p className="m-0 text-sm text-gedempt">
          Let op: een foto van een blok dat uit staat, is via een directe link nog te bekijken. Moet een foto echt offline
          (bijvoorbeeld omdat iemand de toestemming intrekt)? Kies dan Bewerken → Foto weghalen, of verwijder het blok.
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
                <BlokFormulier blok={r} volgendeVolgorde={volgendeVolgorde} onKlaar={klaar} onAnnuleer={() => setBewerk(null)} />
              </li>
            ) : (
              <li key={r.id} className={cn("flex flex-col gap-3 rounded-2xl border p-4", r.zichtbaar ? "border-roze" : "border-dashed border-oudroze bg-creme")}>
                <div className="flex gap-4">
                  {r.foto_pad && (
                    <img src={fotoUrl(r.foto_pad)} alt="" className="h-16 w-24 flex-none rounded-lg object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="m-0 font-bold">
                      {r.titel}{" "}
                      <span className={cn("ml-1 rounded-full px-2 py-[0.1rem] text-sm font-semibold", r.zichtbaar ? "bg-magenta text-white" : "bg-white text-gedempt")}>
                        {r.zichtbaar ? "staat aan" : "staat uit"}
                      </span>
                    </p>
                    <p className="m-0 line-clamp-2 text-sm text-gedempt">{r.tekst}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={bezig} onClick={() => wisselZichtbaar(r)} className={knopSecundair}>
                    {r.zichtbaar ? "Uitzetten" : "Aanzetten"}
                  </button>
                  <button type="button" disabled={bezig || bewerk !== null} onClick={() => { setMelding(""); setBewerk(r.id); }} className={knopSecundair}>
                    Bewerken
                  </button>
                  <button type="button" disabled={bezig || i === 0} onClick={() => verplaats(i, -1)} aria-label={`${r.titel} omhoog`} className={knopSecundair}>↑</button>
                  <button type="button" disabled={bezig || i === rijen.length - 1} onClick={() => verplaats(i, 1)} aria-label={`${r.titel} omlaag`} className={knopSecundair}>↓</button>
                  <button type="button" disabled={bezig} onClick={() => verwijder(r)} aria-label={`Verwijder blok ${r.titel}`} className={knopGevaar}>
                    Verwijderen
                  </button>
                </div>
              </li>
            ),
          )}
          {bewerk === "nieuw" && (
            <li>
              <BlokFormulier blok={null} volgendeVolgorde={volgendeVolgorde} onKlaar={klaar} onAnnuleer={() => setBewerk(null)} />
            </li>
          )}
        </ul>
      )}

      {rijen !== null && bewerk === null && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={vol || bezig} onClick={() => { setMelding(""); setBewerk("nieuw"); }} className="knop-primair cursor-pointer border-0 disabled:cursor-not-allowed disabled:opacity-60">
            Blok toevoegen
          </button>
          {vol && <span className="text-sm text-gedempt">Het maximum van {MAX_BLOKKEN} is bereikt. Verwijder eerst een blok.</span>}
        </div>
      )}
    </div>
  );
};

export default LesblokkenBeheer;

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { cn } from "@/lib/utils";
import { dag, tijd } from "@/lib/boeken";
import Klantkaart from "@/components/beheer/Klantkaart";
import { afzenders, berichten, gesprekken, markeer, ophalen, versturen, type Afzender, type Gesprek, type MailBericht } from "@/lib/mail";

// Blok Mail in het beheer: links de gesprekken, rechts het gekozen gesprek met een antwoordveld.
// Op de telefoon staat één van de twee in beeld. Mail wordt als platte tekst getoond: geen opmaak, geen
// plaatjes en geen klikbare links, zodat een nepmail hier niets kan doen.

const PROEF = import.meta.env.VITE_PROEF === "true";
const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white disabled:opacity-60";
const linkKnop = "min-h-[44px] cursor-pointer self-start border-0 bg-transparent p-0 font-semibold text-aubergine underline";

const wanneer = (iso: string) => {
  const d = new Date(iso);
  const vandaag = new Date();
  return d.toDateString() === vandaag.toDateString() ? `vandaag ${tijd(iso)}` : `${dag(iso)} ${tijd(iso)}`;
};

const meervoud = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

const SOORTEN = [
  { id: "alles", naam: "Alles" },
  { id: "cursist", naam: "Cursisten" },
  { id: "site", naam: "Via de site" },
] as const;
const SOORT_LABEL = { cursist: "Cursist", site: "Via de site" } as const;

const Mail = ({ onVeranderd }: { onVeranderd?: () => void }) => {
  const [lijst, setLijst] = useState<Gesprek[] | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [bezig, setBezig] = useState(false);
  const [metAfgehandeld, setMetAfgehandeld] = useState(false);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [wie, setWie] = useState<Map<string, Afzender>>(new Map());
  const [soort, setSoort] = useState<(typeof SOORTEN)[number]["id"]>("alles");

  const laad = useCallback(async () => {
    try {
      setLijst(await gesprekken());
      setFout("");
      // Namen zijn extra: lukt dat niet, dan blijft de mail gewoon leesbaar.
      setWie(await afzenders().catch(() => new Map<string, Afzender>()));
    } catch (e) {
      setFout((e as Error).message);
    }
  }, []);

  useEffect(() => {
    laad();
  }, [laad]);

  const haalOp = async () => {
    setBezig(true);
    setMelding("");
    setFout("");
    const u = await ophalen();
    setBezig(false);
    if (!u.ok) return setFout(u.fout);
    const delen = [u.opgeslagen ? `${meervoud(u.opgeslagen, "nieuw bericht", "nieuwe berichten")} opgehaald.` : "Geen nieuwe mail."];
    if (u.overgeslagen) {
      delen.push(`${meervoud(u.overgeslagen, "mail", "mails")} van mensen zonder account ${u.overgeslagen === 1 ? "staat" : "staan"} alleen in je gewone mailbox.`);
    }
    if (u.meer) delen.push("Er is nog meer: klik nog een keer.");
    setMelding(delen.join(" "));
    await laad();
    onVeranderd?.();
  };

  const open = (lijst ?? []).filter((g) => metAfgehandeld || !g.afgehandeld);
  const soortVan = (g: Gesprek) => wie.get(g.email)?.soort ?? "site";
  const zichtbaar = open.filter((g) => soort === "alles" || soortVan(g) === soort);
  const gesprek = (lijst ?? []).find((g) => g.id === gekozen) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={haalOp} disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
          {bezig ? "Bezig met ophalen…" : "Nieuwe mail ophalen"}
        </button>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2">
          <input type="checkbox" checked={metAfgehandeld} onChange={(e) => setMetAfgehandeld(e.target.checked)} className="h-5 w-5 accent-aubergine" />
          Ook afgehandelde mail tonen
        </label>
      </div>
      {PROEF && (
        <p className="m-0 rounded-xl bg-creme p-3">
          Proefversie: dit zijn verzonnen voorbeelden. Er komt geen echte mail binnen en er gaat niets de deur uit.
        </p>
      )}
      <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
      {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}

      {wie.size > 0 && (
        <div role="group" aria-label="Welke mail wil je zien?" className="flex flex-wrap gap-2">
          {SOORTEN.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={soort === x.id}
              onClick={() => {
                setSoort(x.id);
                setGekozen(null);
              }}
              className={cn(
                "min-h-[44px] cursor-pointer rounded-full border-[1.5px] px-4 text-[0.9375rem] font-semibold",
                soort === x.id ? "border-magenta bg-magenta text-white" : "border-oudroze bg-white text-aubergine hover:border-aubergine",
              )}
              style={{ fontFamily: "inherit" }}
            >
              {x.naam} ({x.id === "alles" ? open.length : open.filter((g) => soortVan(g) === x.id).length})
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={cn("min-w-0", gekozen && "hidden lg:block")}>
          {lijst === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}
          {lijst !== null && zichtbaar.length === 0 && (
            <p className="m-0 text-gedempt">{metAfgehandeld ? "Er staat nog geen mail in het beheer." : "Geen openstaande mail."}</p>
          )}
          {zichtbaar.length > 0 && (
            <ul aria-label="Gesprekken" className="m-0 flex list-none flex-col gap-2 p-0">
              {zichtbaar.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => setGekozen(g.id)}
                    aria-current={g.id === gekozen ? "true" : undefined}
                    className={cn(
                      "flex w-full cursor-pointer flex-col gap-1 rounded-2xl border-[1.5px] p-3 text-left",
                      g.id === gekozen ? "border-aubergine bg-roze" : "border-roze bg-white hover:border-aubergine",
                    )}
                    style={{ font: "inherit" }}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className={cn("min-w-0 break-words", g.ongelezen > 0 ? "font-bold" : "font-semibold")}>{g.onderwerp || "(geen onderwerp)"}</span>
                      {g.ongelezen > 0 && (
                        <span className="shrink-0 rounded-full bg-magenta px-2 text-sm font-bold text-white">
                          {g.ongelezen}
                          <span className="sr-only"> ongelezen</span>
                        </span>
                      )}
                    </span>
                    {wie.get(g.email)?.naam && <span className="text-[0.9375rem]">{wie.get(g.email)?.naam}</span>}
                    <span className="break-all text-[0.9375rem] text-gedempt">{g.email}</span>
                    <span className="text-sm text-gedempt">
                      {wie.has(g.email) && `${SOORT_LABEL[soortVan(g)]} · `}
                      {wanneer(g.laatste_op)}
                      {g.afgehandeld ? " · afgehandeld" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("min-w-0", !gekozen && "hidden lg:block")}>
          {gesprek ? (
            <GesprekWeergave
              key={gesprek.id}
              gesprek={gesprek}
              naam={wie.get(gesprek.email)?.naam ?? null}
              onTerug={() => setGekozen(null)}
              onVeranderd={async () => {
                await laad();
                onVeranderd?.();
              }}
            />
          ) : (
            <p className="m-0 hidden text-gedempt lg:block">Kies links een gesprek.</p>
          )}
        </div>
      </div>
    </div>
  );
};

const GesprekWeergave = ({ gesprek, naam, onTerug, onVeranderd }: { gesprek: Gesprek; naam: string | null; onTerug: () => void; onVeranderd: () => Promise<void> }) => {
  const [rijen, setRijen] = useState<MailBericht[] | null>(null);
  const [fout, setFout] = useState("");
  const [melding, setMelding] = useState("");
  const [tekst, setTekst] = useState("");
  const [bezig, setBezig] = useState(false);
  const [kaartOpen, setKaartOpen] = useState(false);
  const kop = useRef<HTMLHeadingElement>(null);

  const laad = useCallback(async () => {
    try {
      setRijen(await berichten(gesprek.id));
    } catch (e) {
      setFout((e as Error).message);
    }
  }, [gesprek.id]);

  // Openen telt als lezen. Daarna de focus op de kop, zodat een schermlezer meteen weet waar hij is.
  useEffect(() => {
    laad();
    kop.current?.focus();
    if (gesprek.ongelezen > 0) markeer(gesprek.id, { gelezen: true }).then(onVeranderd, () => undefined);
    // Alleen bij het openen van een ander gesprek.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gesprek.id]);

  const stuur = async (e: FormEvent) => {
    e.preventDefault();
    if (!tekst.trim()) return setFout("Schrijf eerst een antwoord.");
    setBezig(true);
    setFout("");
    setMelding("");
    const u = await versturen(gesprek.id, tekst);
    setBezig(false);
    if (!u.ok) return setFout(u.fout);
    setTekst("");
    setMelding(
      PROEF
        ? "In de proefversie gaat er geen mail weg. Je antwoord staat wel in het gesprek."
        : u.kopie
          ? "Je antwoord is verstuurd."
          : "Je antwoord is verstuurd. Het staat alleen niet in de map Verzonden van je gewone mailbox.",
    );
    await laad();
    await onVeranderd();
  };

  const wisselAfgehandeld = async () => {
    try {
      await markeer(gesprek.id, { afgehandeld: !gesprek.afgehandeld });
      setMelding(gesprek.afgehandeld ? "Het gesprek staat weer open." : "Het gesprek is afgehandeld.");
      await onVeranderd();
    } catch (e) {
      setFout((e as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onTerug} className={cn(linkKnop, "lg:hidden")}>
        ← Terug naar alle mail
      </button>
      <div className="flex flex-col gap-1">
        <h3 ref={kop} tabIndex={-1} className="m-0 break-words font-kop text-xl font-medium text-aubergine outline-none">
          {gesprek.onderwerp || "(geen onderwerp)"}
        </h3>
        <p className="m-0 break-all text-gedempt">{naam ? `${naam}, ${gesprek.email}` : gesprek.email}</p>
        <button type="button" aria-expanded={kaartOpen} onClick={() => setKaartOpen((o) => !o)} className={`${knopSecundair} mt-1 self-start`}>
          {kaartOpen ? "Sluit account" : "Bekijk account"}
        </button>
      </div>
      {kaartOpen && <Klantkaart email={gesprek.email} />}

      {rijen === null && !fout && <p className="m-0 text-gedempt">Laden…</p>}
      {rijen && (
        <ol aria-label="Berichten" className="m-0 flex list-none flex-col gap-3 p-0">
          {rijen.map((b) => (
            <li key={b.id} className={cn("rounded-2xl p-4", b.richting === "uit" ? "ml-4 bg-roze sm:ml-10" : "mr-4 bg-creme sm:mr-10")}>
              <p className="m-0 mb-2 text-sm text-gedempt">
                <span className="font-semibold text-aubergine">{b.richting === "uit" ? "Jij" : b.van}</span> · {wanneer(b.datum)}
              </p>
              <p className="m-0 whitespace-pre-wrap break-words">{b.tekst || "(geen tekst)"}</p>
              {b.heeft_bijlage && (
                <p className="m-0 mt-2 text-sm font-semibold text-gedempt">Met bijlage. Die staat alleen in je gewone mailbox.</p>
              )}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={stuur} noValidate className="flex flex-col gap-3">
        <label htmlFor={`antwoord-${gesprek.id}`} className="font-bold">Je antwoord</label>
        <textarea
          id={`antwoord-${gesprek.id}`}
          value={tekst}
          onChange={(e) => setTekst(e.target.value)}
          rows={6}
          maxLength={20000}
          className="invoer min-h-[9rem] resize-y"
        />
        <p role="status" className={melding ? "m-0 font-semibold text-aubergine" : "sr-only"}>{melding}</p>
        {fout && <p role="alert" className="m-0 font-semibold text-fout">{fout}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={bezig} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
            {bezig ? "Even geduld…" : "Versturen"}
          </button>
          <button type="button" onClick={wisselAfgehandeld} className={knopSecundair}>
            {gesprek.afgehandeld ? "Weer openzetten" : "Markeer als afgehandeld"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Mail;

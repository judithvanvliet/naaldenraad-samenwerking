import { useEffect, useRef, useState } from "react";
import { mailDeelnemers } from "@/lib/mail";

// Na het verplaatsen van een les: wil je de deelnemers mailen? Judith kiest zelf en schrijft haar eigen tekst
// (overleg 15-12). De adressen haalt de database op; elke deelnemer krijgt een eigen mail.

const PROEF = import.meta.env.VITE_PROEF === "true";
const knopTweede =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine no-underline hover:bg-aubergine hover:text-white disabled:opacity-60";

export type LesMailVraag = { id: string; les: string; oud: string; nieuw: string; adressen: string[] };

const LesMail = ({ vraag, onKlaar }: { vraag: LesMailVraag; onKlaar: (melding: string) => void }) => {
  const n = vraag.adressen.length;
  const [tekst, setTekst] = useState(
    `Hallo,\n\nDe les ${vraag.les} van ${vraag.oud} is verplaatst naar ${vraag.nieuw}. Je plek verhuist mee.\n\nKun je dan niet? Laat het me weten, dan zoeken we samen een andere les.\n\nGroet,\nJudith\nNaald&Raad`,
  );
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState("");
  // Zolang de mailbox niet gekoppeld is, gaat het via het eigen mailprogramma. Adressen in bcc, zodat niemand ze ziet.
  const [zelf, setZelf] = useState(false);
  const kop = useRef<HTMLHeadingElement>(null);
  useEffect(() => kop.current?.focus(), []);

  const verstuur = async () => {
    if (!tekst.trim()) return setFout("Schrijf eerst een bericht.");
    setBezig(true);
    setFout("");
    const u = await mailDeelnemers(vraag.id, tekst.trim());
    setBezig(false);
    if (!u.ok) {
      setZelf(u.code === "geen_mailbox");
      return setFout(u.code === "geen_mailbox" ? "De mailbox is nog niet gekoppeld. Verstuur de mail vanuit je eigen mailprogramma." : u.fout);
    }
    if (u.mislukt > 0) return setFout(`${u.verstuurd} van de ${n} mails zijn verstuurd. Bel of mail de anderen zelf.`);
    onKlaar(PROEF ? "In de proefversie gaat er geen mail weg. Straks krijgt elke deelnemer je bericht." : n === 1 ? "De mail is verstuurd." : `De mail is naar ${n} deelnemers verstuurd.`);
  };

  return (
    <section aria-labelledby="lesmail-kop" className="flex flex-col gap-3 rounded-2xl border-2 border-magenta bg-white p-4">
      <h3 id="lesmail-kop" ref={kop} tabIndex={-1} className="m-0 text-[1.1875rem] font-bold outline-none">
        Wil je {n === 1 ? "de deelnemer" : `de ${n} deelnemers`} mailen?
      </h3>
      <p className="m-0">
        {vraag.les} staat nu op {vraag.nieuw}. Pas de tekst aan zoals jij het wilt zeggen.
      </p>
      <label className="flex flex-col gap-1 font-bold">
        Je bericht
        <textarea value={tekst} rows={9} maxLength={20000} onChange={(e) => setTekst(e.target.value)} className="invoer resize-y font-normal" />
      </label>
      <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
      <div className="flex flex-wrap gap-3">
        {zelf ? (
          <a
            href={`mailto:?bcc=${vraag.adressen.map(encodeURIComponent).join(",")}&subject=${encodeURIComponent(`Je les is verplaatst: ${vraag.les}`)}&body=${encodeURIComponent(tekst.trim().replace(/\n/g, "\r\n"))}`}
            className="knop-primair no-underline"
          >
            Open in je mailprogramma
          </a>
        ) : (
          <button type="button" disabled={bezig} onClick={verstuur} className="knop-primair cursor-pointer border-0 disabled:opacity-70">
            {bezig ? "Even geduld…" : "Mail versturen"}
          </button>
        )}
        <button type="button" disabled={bezig} onClick={() => onKlaar(zelf ? "" : "Er is geen mail verstuurd.")} className={knopTweede}>
          {zelf ? "Klaar" : "Niet mailen"}
        </button>
      </div>
    </section>
  );
};

export default LesMail;

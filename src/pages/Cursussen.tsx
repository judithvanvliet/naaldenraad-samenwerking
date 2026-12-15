import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Kader, { kaart, knopPrimair } from "@/components/boeken/Kader";
import type { Cursusinfo } from "@/lib/cursusinfo";
import { boekLink, useCursussen } from "@/lib/cursusteksten";

const PROEF = import.meta.env.VITE_PROEF === "true";

/** Knop naar het boeken: de agenda, of een site van buiten als de cursus daar geboekt wordt. */
const BoekKnop = ({ c }: { c: Cursusinfo }) =>
  c.boeken ? (
    <p className="m-0">
      <a href={c.boeken.url} target="_blank" rel="noopener noreferrer" className={`${knopPrimair} inline-flex min-h-[44px] items-center no-underline`}>
        {c.boeken.knop}
      </a>
    </p>
  ) : (
    <p className="m-0">
      <Link to={boekLink(c.id)} className={`${knopPrimair} inline-flex min-h-[44px] items-center no-underline`}>
        {boekLink(c.id).includes("aanbod") ? "Bekijk de lessen in de agenda" : "Bekijk data en prijs"}
      </Link>
    </p>
  );

/** Wat elke cursus en les inhoudt. Prijzen en data staan in de agenda, die komen uit de database. */
const Cursussen = () => {
  const cursussen = useCursussen();
  // ?naar=kids-studio, want de proefversie gebruikt routes achter een # en heeft dus geen gewone ankers.
  const [params] = useSearchParams();
  const naar = params.get("naar");

  useEffect(() => {
    const oud = document.title;
    document.title = "Cursussen en lessen – Naald&Raad";
    return () => {
      document.title = oud;
    };
  }, []);
  useEffect(() => {
    const doel = document.getElementById(naar ?? window.location.hash.slice(1));
    if (doel) doel.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [naar]);

  return (
    <Kader titel="Cursussen en lessen" proef={PROEF}>
      <p className="m-0 -mt-3 text-lg">Hier lees je wat elke cursus en les inhoudt.</p>
      <nav aria-label="Op deze pagina" className={`${kaart} !py-3`}>
        <ul className="m-0 flex list-none flex-col divide-y divide-roze p-0">
          {cursussen.map((c) => (
            <li key={c.id}>
              <a
                href={`#${c.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  const rustig = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                  document.getElementById(c.id)?.scrollIntoView({ behavior: rustig ? "auto" : "smooth" });
                }}
                className="group flex min-h-[56px] items-center justify-between gap-3 py-2 text-aubergine no-underline"
              >
                <span className="flex flex-col">
                  <span className="font-bold group-hover:underline">{c.titel}</span>
                  <span className="text-[0.9375rem] text-gedempt">{c.opzet}</span>
                </span>
                <span aria-hidden="true">↓</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {cursussen.map((c) => (
        <section key={c.id} id={c.id} className={`${kaart} flex scroll-mt-4 flex-col gap-3`} aria-labelledby={`${c.id}-kop`}>
          <div className="flex flex-col gap-1">
            <h2 id={`${c.id}-kop`} className="kop-h2">{c.titel}</h2>
            <p className="m-0 font-semibold text-aubergine">{c.opzet}</p>
          </div>
          <dl className="m-0 grid gap-x-4 gap-y-2 sm:grid-cols-[auto_1fr]">
            <dt className="font-semibold">Voor wie</dt>
            <dd className="m-0">{c.voorWie}</dd>
            <dt className="font-semibold">Inbegrepen</dt>
            <dd className="m-0">{c.inbegrepen}</dd>
          </dl>
          {c.boeken && <p className="m-0 font-semibold">{c.boeken.tekst}</p>}
          <BoekKnop c={c} />
          {c.alineas.map((a, i) => (
            <p key={i} className="m-0">{a}</p>
          ))}
          {c.boeken && <p className="m-0 font-semibold">{c.boeken.tekst}</p>}
          <BoekKnop c={c} />
        </section>
      ))}
    </Kader>
  );
};

export default Cursussen;

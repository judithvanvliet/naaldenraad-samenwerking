import { useEffect } from "react";
import { Link } from "react-router-dom";
import Kader, { kaart, knopPrimair } from "@/components/boeken/Kader";
import { CURSUSINFO, type Cursusinfo } from "@/lib/cursusinfo";

const PROEF = import.meta.env.VITE_PROEF === "true";
const ZICHTBAAR = CURSUSINFO.filter((c) => !c.verborgen);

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
      <Link to="/boeken" className={`${knopPrimair} inline-flex min-h-[44px] items-center no-underline`}>Naar de agenda om te boeken</Link>
    </p>
  );

/** Wat elke cursus en les inhoudt. Prijzen en data staan in de agenda, die komen uit de database. */
const Cursussen = () => {
  useEffect(() => {
    const oud = document.title;
    document.title = "Cursussen en lessen – Naald&Raad";
    const doel = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null;
    if (doel) doel.scrollIntoView();
    else window.scrollTo(0, 0);
    return () => {
      document.title = oud;
    };
  }, []);

  return (
    <Kader titel="Cursussen en lessen" proef={PROEF}>
      <nav aria-label="Op deze pagina" className={`${kaart} flex flex-col gap-2`}>
        <p className="m-0 text-gedempt">
          Hier lees je wat elke cursus en les inhoudt. Data, prijzen en vrije plekken vind je in de{" "}
          <Link to="/boeken">agenda</Link>.
        </p>
        <ul className="m-0 flex flex-wrap gap-x-5 gap-y-1 pl-0 font-semibold [list-style:none]">
          {ZICHTBAAR.map((c) => (
            <li key={c.id}>
              {/* De proefversie gebruikt routes achter een #, dus een gewoon anker zou de route wijzigen: zelf scrollen. */}
              <a
                href={`#${c.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(c.id)?.scrollIntoView({ behavior: "smooth" });
                }}
                className="inline-flex min-h-[44px] items-center"
              >
                {c.titel}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {ZICHTBAAR.map((c) => (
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

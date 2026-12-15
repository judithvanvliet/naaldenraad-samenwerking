import Fotostrook from "./Fotostrook";
import { fotoUrl, useLesblokken, type Lesblok } from "@/lib/lesblokken";
import { BOEKEN_ZICHTBAAR } from "@/lib/config";
import { cn } from "@/lib/utils";

// Kaartbreedte per aantal kolommen (gap-5 = 1,25rem). Tailwind heeft de klassen letterlijk nodig.
const BREEDTE = {
  2: "w-full sm:w-[calc((100%-1.25rem)/2)]",
  3: "w-full sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]",
} as const;

/** Maximaal 3 naast elkaar; een onvolledige rij staat in het midden. 4 blokken als 2 + 2 (rustiger dan 3 + 1). */
function kolommen(aantal: number): 2 | 3 {
  return aantal <= 2 || aantal === 4 ? 2 : 3;
}

/** In de proefversie staan de routes achter een #. */
const BASIS = import.meta.env.VITE_PROEF === "true" ? "#" : "";

/** Een lesblok verwijst naar het bijpassende deel van de boekpagina, herkend aan de titel die Judith invult. */
export const boekDoel = (titel: string): string | null =>
  /kids|kinder/i.test(titel)
    ? "/boeken?aanbod=kids-studio"
    : /eigen project/i.test(titel)
      ? "/boeken?aanbod=eigen-project"
      : /cursus/i.test(titel)
        ? "/boeken?deel=cursus"
        : null;

const Kaart = ({ les, breedte }: { les: Lesblok; breedte: string }) => (
  <li className={cn("flex flex-col overflow-hidden rounded-2xl border border-roze bg-white", breedte)}>
    {les.foto_pad && (
      <img
        src={fotoUrl(les.foto_pad)}
        alt={les.foto_alt ?? ""}
        loading="lazy"
        width={1600}
        height={1067}
        className="block aspect-[3/2] h-auto w-full object-cover"
      />
    )}
    <div className="flex flex-col gap-2 p-6">
      <h3 className="m-0 break-words text-[1.1875rem] font-bold text-aubergine">{les.titel}</h3>
      <p className="m-0 whitespace-pre-line break-words text-gedempt">{les.tekst}</p>
      {BOEKEN_ZICHTBAAR && boekDoel(les.titel) && (
        <a href={`${BASIS}${boekDoel(les.titel)}`} aria-label={`Boeken: ${les.titel}`} className="mt-1 inline-flex min-h-[44px] items-center self-start font-semibold text-aubergine underline">
          Bekijk en boek
        </a>
      )}
    </div>
  </li>
);

const Lessen = () => {
  const stand = useLesblokken();

  return (
    <section id="lessen" className="px-6 py-[4.5rem]">
      <div className="mx-auto flex max-w-pagina flex-col gap-8">
        <div className="flex max-w-[680px] flex-col gap-2">
          <h2 className="kop-h2">Wat je kunt verwachten</h2>
          <p className="m-0 text-gedempt">
            Kleine groepen, gezellig aan de naaitafel. De machines, de hulpmiddelen en een kop koffie of thee staan voor je klaar.
          </p>
        </div>

        {stand.status === "laden" && (
          <ul aria-hidden="true" className="m-0 flex list-none flex-wrap justify-center gap-5 p-0">
            {[0, 1, 2].map((i) => (
              <li key={i} className={cn("h-40 rounded-2xl border border-roze bg-white motion-safe:animate-pulse", BREEDTE[3])} />
            ))}
          </ul>
        )}

        {stand.status === "ok" && stand.blokken.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap justify-center gap-5 p-0">
            {stand.blokken.map((les) => (
              <Kaart key={les.id} les={les} breedte={BREEDTE[kolommen(stand.blokken.length)]} />
            ))}
          </ul>
        )}

        {(stand.status === "fout" || (stand.status === "ok" && stand.blokken.length === 0)) && (
          <p className="m-0 rounded-2xl border border-roze bg-white p-6 text-center font-semibold text-aubergine">
            Het lesaanbod volgt binnenkort.
          </p>
        )}

        {BOEKEN_ZICHTBAAR && (
          <div className="flex flex-col items-center gap-4 rounded-2xl border border-roze bg-white p-6 text-center sm:flex-row sm:justify-between sm:text-left">
            <div className="flex flex-col gap-1">
              <h3 className="m-0 text-[1.1875rem] font-bold text-aubergine">Kies je les in de agenda</h3>
              <p className="m-0 text-gedempt">
                Je ziet per les hoeveel plekken er vrij zijn en je betaalt meteen online. Boeken doe je met een
                account. Daarin vind je je lessen en facturen terug.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap justify-center gap-3">
              <a href={`${BASIS}/boeken`} className="knop-primair no-underline">Naar de agenda</a>
              <a
                href={`${BASIS}/account`}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border-[1.5px] border-aubergine px-5 font-semibold text-aubergine no-underline hover:bg-aubergine hover:text-white"
              >
                Mijn account
              </a>
            </div>
          </div>
        )}

        <Fotostrook />
      </div>
    </section>
  );
};

export default Lessen;

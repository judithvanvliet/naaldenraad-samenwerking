import Fotovlak from "./Fotovlak";
import { FOTOS } from "@/lib/inhoud";
import { fotoUrl, useLesblokken, type Lesblok } from "@/lib/lesblokken";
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

        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
          <Fotovlak {...FOTOS.les} className="aspect-[3/2]" />
          <Fotovlak {...FOTOS.werk} className="aspect-[3/2]" />
        </div>
      </div>
    </section>
  );
};

export default Lessen;

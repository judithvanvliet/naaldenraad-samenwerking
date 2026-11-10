import Fotovlak from "./Fotovlak";
import { FOTOS } from "@/lib/inhoud";

const LESSEN = [
  {
    titel: "De basis",
    tekst: "Nog nooit achter een naaimachine gezeten? Stap voor stap leer je de machine kennen en maak je je eerste eigen stuk.",
  },
  {
    titel: "Werken aan je eigen project",
    tekst: "Neem je eigen stof, patroon of upcycle-item mee. Ik help je met de stappen die jij lastig vindt, en met de pasvorm.",
  },
  {
    titel: "Upcycling",
    tekst: "Van oud naar nieuw: geef die oude jeans of dat geliefde kledingstuk een tweede leven.",
  },
  {
    titel: "Kids Studio",
    // Blokken "van vakantie tot vakantie" nog te bevestigen door Judith (open punt 2).
    tekst:
      "Op woensdagmiddag leren creatieve kinderen vanaf 8 jaar naaien. In blokken van vakantie tot vakantie maken ze toegankelijke projecten, zoals een etui of een scrunchie.",
  },
];

const Lessen = () => (
  <section id="lessen" className="px-6 py-[4.5rem]">
    <div className="mx-auto flex max-w-pagina flex-col gap-8">
      <div className="flex max-w-[680px] flex-col gap-2">
        <h2 className="kop-h2">Wat je kunt verwachten</h2>
        <p className="m-0 text-gedempt">
          Kleine groepen, gezellig aan de naaitafel. De machines, de hulpmiddelen en een kop koffie of thee staan voor je klaar.
        </p>
      </div>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-5 p-0">
        {LESSEN.map((les) => (
          <li key={les.titel} className="flex flex-col gap-2 rounded-2xl border border-roze bg-white p-6">
            <h3 className="m-0 text-[1.1875rem] font-bold text-aubergine">{les.titel}</h3>
            <p className="m-0 text-gedempt">{les.tekst}</p>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5">
        <Fotovlak {...FOTOS.les} className="aspect-[3/2]" />
        <Fotovlak {...FOTOS.werk} className="aspect-[3/2]" />
      </div>
    </div>
  </section>
);

export default Lessen;

import Fotovlak from "./Fotovlak";
import { BEDRIJF, FOTOS } from "@/lib/inhoud";

const OverJudith = () => (
  <section id="over" className="px-6 py-[4.5rem]">
    <div className="mx-auto flex max-w-pagina flex-wrap items-center gap-12">
      <Fotovlak {...FOTOS.judith} className="aspect-[4/5] w-full min-w-0 max-w-[420px] flex-[1_1_320px] rounded-[20px]" />
      <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-4">
        <h2 className="kop-h2">Hoi, ik ben Judith</h2>
        <p className="m-0">
          In 2012 studeerde ik af in Fashion Design aan de HKU. Daarna begon ik mijn eigen label. Mijn ontwerpen waren te zien
          op catwalks en exposities en hingen bij speciaalzaken.
        </p>
        <p className="m-0">
          Naast mijn eigen collecties maak ik kleding voor privéklanten die iets bijzonders zoeken, help ik kleine labels op
          weg met hun eerste collectie en maak ik illustraties.
        </p>
        <p className="m-0">
          Duurzaamheid zit in alles wat ik maak: duurzame stoffen, upcycling en tijdloze ontwerpen die lang meegaan. Met
          Naald&amp;Raad deel ik dat met jou, zodat je zelf leert maken, repareren en hergebruiken.
        </p>
        <p className="m-0">
          Of je nu nog nooit achter een naaimachine hebt gezeten of al jaren naait: ik help je verder, in je eigen tempo.
        </p>
        <p className="m-0">
          <a href={BEDRIJF.websiteJudith} className="inline-flex min-h-[44px] items-center font-bold" rel="noopener noreferrer">
            Bekijk mijn eigen werk op judithvanvliet.nl
          </a>
        </p>
      </div>
    </div>
  </section>
);

export default OverJudith;

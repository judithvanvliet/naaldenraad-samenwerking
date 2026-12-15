import { Link } from "react-router-dom";
import { opnieuwBeginnen } from "./db";

/** Balk bovenaan in de proefversie: wat dit is, en opnieuw beginnen. Niet vast, zodat de vaste kop van het beheer
 *  er niet onder valt. */
const Balk = () => (
  <div className="relative z-50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-aubergine px-4 py-2 text-center text-[0.9375rem] text-white">
    <span>
      <strong>Proefversie.</strong> Wat je hier invult, blijft in deze browser en gaat nergens heen. Er komt geen mail.
    </span>
    <span className="flex flex-wrap justify-center gap-x-4">
      <Link to="/boeken" className="font-semibold text-white underline">Agenda</Link>
      <Link to="/beheer" className="font-semibold text-white underline">Beheer</Link>
      <Link to="/site-lessen" className="font-semibold text-white underline">Lesblokken op de site</Link>
      <button
        type="button"
        onClick={() => {
          if (!window.confirm("Alles wat je in de proef hebt ingevuld wissen en opnieuw beginnen?")) return;
          opnieuwBeginnen();
          window.location.hash = "#/boeken";
          window.location.reload();
        }}
        className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-white underline"
      >
        Opnieuw beginnen
      </button>
    </span>
  </div>
);

export default Balk;

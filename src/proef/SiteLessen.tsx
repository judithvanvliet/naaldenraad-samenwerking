import { Link } from "react-router-dom";
import Lessen from "@/components/Lessen";

/** Alleen in de proefversie: het deel van de startpagina dat Judith in het beheer vult, zodat ze haar blokken en foto's ziet. */
const SiteLessen = () => (
  <main className="min-h-screen bg-creme">
    <p className="mx-auto m-0 max-w-pagina px-6 pt-6">
      Zo staan je lesblokken en foto's op de startpagina. Aanpassen doe je in het <Link to="/beheer">beheer</Link>.
    </p>
    <Lessen />
  </main>
);

export default SiteLessen;

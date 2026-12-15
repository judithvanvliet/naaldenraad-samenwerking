import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import Klantmenu from "@/components/Klantmenu";
import { onthoudenCode } from "@/lib/boeken";

export const kaart = "rounded-[20px] bg-white p-6 sm:p-8";
export const knopSecundair =
  "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine no-underline hover:bg-aubergine hover:text-white disabled:cursor-not-allowed disabled:opacity-60";
export const knopPrimair = "knop-primair cursor-pointer border-0 disabled:cursor-not-allowed disabled:opacity-60";

/** Band bovenaan zolang de database in proefmodus staat. Op productie staat proefmodus uit en verdwijnt hij. */
export const Proefband = () => (
  <div role="note" className="bg-aubergine px-4 py-2 text-center text-[0.9375rem] font-semibold text-white">
    Proefomgeving. Lestijden en prijzen zijn voorbeelden en je betaalt niet echt.
  </div>
);

/** Gedeelde opmaak van de boekpagina's: proefband, kop met navigatie, en de inhoud op roze. */
const Kader = ({ titel, proef, breed, children }: { titel: string; proef: boolean; breed?: boolean; children: ReactNode }) => {
  const code = onthoudenCode();
  return (
    <div className="min-h-screen bg-roze">
      {proef && <Proefband />}
      <div className="px-4 py-8 sm:px-6 sm:py-10">
        <main className={`mx-auto flex flex-col gap-6 ${breed ? "max-w-[1100px]" : "max-w-[760px]"}`}>
          <div className="flex items-center gap-x-4 gap-y-1 md:flex-wrap md:justify-between">
            <Klantmenu />
            <h1 className="m-0 font-kop text-3xl font-medium text-magenta">{titel}</h1>
            <nav aria-label="Boeken" className="hidden flex-wrap gap-x-5 font-semibold md:flex">
              <Link to="/boeken" className="inline-flex min-h-[44px] items-center">Agenda</Link>
              <Link to="/cursussen" className="inline-flex min-h-[44px] items-center">Cursussen</Link>
              {code && <Link to={`/mijn/${code}`} className="inline-flex min-h-[44px] items-center">Mijn lessen</Link>}
              <Link to="/account" className="inline-flex min-h-[44px] items-center">Mijn account</Link>
              <Link to="/" reloadDocument className="inline-flex min-h-[44px] items-center">Naar de site</Link>
            </nav>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
};

export default Kader;

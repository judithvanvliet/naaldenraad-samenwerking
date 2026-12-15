import Klantmenu from "@/components/Klantmenu";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useNoindex } from "@/lib/noindex";

/** Gedeelde opmaak van de account- en boekpagina's: kop met navigatie en de inhoud op roze. */
const Kader = ({ titel, children, ingelogd, breed }: { titel: string; children: ReactNode; ingelogd?: boolean; breed?: boolean }) => {
  useNoindex(`${titel} – Naald&Raad`);
  return (
    <div className="min-h-screen bg-roze px-4 py-8 sm:px-6 sm:py-10">
      {/* Formulieren blijven smal en leesbaar; Mijn account mag op een groot scherm breder, in twee kolommen. */}
      <main className={`mx-auto flex flex-col gap-6 ${breed ? "max-w-[1100px]" : "max-w-[760px]"}`}>
        <div className="flex items-center gap-x-4 gap-y-1 md:flex-wrap md:justify-between">
          <Klantmenu />
          <h1 className="m-0 font-kop text-3xl font-medium text-magenta">{titel}</h1>
          <nav aria-label="Account" className="hidden flex-wrap gap-x-5 font-semibold md:flex">
            {ingelogd && <Link to="/account" className="inline-flex min-h-[44px] items-center">Mijn account</Link>}
            <Link to="/" reloadDocument className="inline-flex min-h-[44px] items-center">Naar de site</Link>
          </nav>
        </div>
        {children}
      </main>
    </div>
  );
};

/** Veld met label en optionele uitleg. */
export const Veld = ({ id, label, uitleg, children }: { id: string; label: string; uitleg?: string; children: ReactNode }) => (
  <div className="flex flex-col gap-[0.35rem]">
    <label htmlFor={id} className="font-bold">{label}</label>
    {uitleg && <p id={`${id}-uitleg`} className="m-0 text-[0.9375rem] text-gedempt">{uitleg}</p>}
    {children}
  </div>
);

export const Melding = ({ fout, status }: { fout?: string; status?: string }) => (
  <>
    <p role="alert" className={fout ? "m-0 font-semibold text-fout" : "sr-only"}>{fout}</p>
    {status !== undefined && <p role="status" className={status ? "m-0 font-semibold text-aubergine" : "sr-only"}>{status}</p>}
  </>
);

export default Kader;

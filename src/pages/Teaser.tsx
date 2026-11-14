import enTeken from "@/assets/en-teken-naald.svg";
import { BEDRIJF } from "@/lib/inhoud";
import { InstagramIcoon } from "@/components/Kopbalk";
import Startscherm from "@/components/Startscherm";

// Tijdelijke teaser voor naaldenraad.nl tot de livegang van de volledige site: alleen het &-teken met de naald,
// de Instagram-link en de footer. Bij het eerste bezoek speelt eenmalig de logo-animatie (Startscherm). Bewust zonder formulier: er worden hier geen persoonsgegevens verzameld.
const Teaser = () => (
  <div className="flex min-h-screen flex-col bg-roze">
    <Startscherm />
    <main className="flex flex-1 flex-col items-center justify-center gap-10 px-6 py-12">
      <h1 className="sr-only-veld">Naald&amp;Raad – naailessen in Noordwijk</h1>
      <img
        src={enTeken}
        alt="Naald&Raad: een &-teken van draad met een naald"
        width={343}
        height={271}
        {...{ fetchpriority: "high" }}
        className="block h-auto w-[min(80vw,620px)]"
      />
      <a
        href={BEDRIJF.instagramUrl}
        className="inline-flex min-h-[44px] items-center gap-2 font-semibold text-aubergine no-underline hover:text-magenta hover:underline"
        rel="noopener noreferrer"
      >
        <InstagramIcoon />
        <span>{BEDRIJF.instagramNaam}</span>
      </a>
    </main>
    <footer className="bg-aubergine px-6 py-6 text-[0.9375rem] text-footertekst">
      <div className="mx-auto max-w-pagina">
        {BEDRIJF.naam} · {BEDRIJF.eigenaar} · Noordwijk
      </div>
    </footer>
  </div>
);

export default Teaser;

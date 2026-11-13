import logo from "@/assets/logo-rond-wit.webp";
import { BEDRIJF } from "@/lib/inhoud";
import { InstagramIcoon } from "@/components/Kopbalk";

// Tijdelijke teaser voor naaldenraad.nl tot de livegang van de volledige site.
// Bewust zonder formulier, beheer en privacypagina: er worden hier geen persoonsgegevens verzameld.
const Teaser = () => (
  <div className="flex min-h-screen flex-col bg-roze">
    <main className="flex flex-1 items-center px-6 py-12">
      <div className="mx-auto flex max-w-pagina flex-wrap items-center gap-12">
        <div className="flex min-w-0 flex-[1_1_360px] justify-center">
          <img
            src={logo}
            alt="Naald&Raad"
            width={640}
            height={640}
            {...{ fetchpriority: "high" }}
            className="block h-auto w-full max-w-[360px]"
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-5">
          <p className="m-0 text-sm font-bold uppercase tracking-[0.08em] text-aubergine">Binnenkort · vanaf januari</p>
          <h1 className="m-0 font-kop text-[2.5rem] font-medium leading-[1.05] text-magenta sm:text-[3.25rem]">
            Leren naaien in Noordwijk
          </h1>
          <p className="m-0 text-xl font-semibold">Jouw plek voor naailes, ontwerp &amp; advies.</p>
          <p className="m-0">
            Vanaf januari kun je bij Naald&amp;Raad naailes volgen, hier in Noordwijk. In kleine groepen leer je naaien,
            of je nu helemaal opnieuw begint of al een eigen project hebt liggen. De website is bijna klaar. Volg
            Naald&amp;Raad op Instagram, dan zie je als eerste waar en wanneer de lessen starten.
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            <a href={BEDRIJF.instagramUrl} className="knop-primair gap-2" rel="noopener noreferrer">
              <InstagramIcoon />
              <span>Volg {BEDRIJF.instagramNaam}</span>
            </a>
          </div>
        </div>
      </div>
    </main>
    <footer className="bg-aubergine px-6 py-6 text-[0.9375rem] text-footertekst">
      <div className="mx-auto max-w-pagina">
        {BEDRIJF.naam} · {BEDRIJF.eigenaar} · Noordwijk
      </div>
    </footer>
  </div>
);

export default Teaser;

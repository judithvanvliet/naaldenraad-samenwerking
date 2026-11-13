import { Link } from "react-router-dom";
import { BEDRIJF } from "@/lib/inhoud";

const link = "inline-flex min-h-[44px] items-center text-white underline hover:text-roze";

const Footer = () => (
  <footer className="bg-aubergine px-6 py-10 text-footertekst">
    <div className="mx-auto flex max-w-pagina flex-wrap justify-between gap-6 text-[0.9375rem]">
      <div className="flex flex-col gap-1">
        <strong className="font-kop text-2xl font-medium text-white">{BEDRIJF.naam}</strong>
        <span>Naailes, ontwerp &amp; advies · Noordwijk</span>
        <span>{BEDRIJF.eigenaar}</span>
        <span>KvK {BEDRIJF.kvk}</span>
        <a href={`mailto:${BEDRIJF.email}`} className={link}>
          {BEDRIJF.email}
        </a>
      </div>
      <nav aria-label="Voettekst" className="flex flex-col">
        <a href={BEDRIJF.instagramUrl} className={link} rel="noopener noreferrer">
          Instagram {BEDRIJF.instagramNaam}
        </a>
        <Link to="/privacy" className={link}>
          Privacyverklaring
        </Link>
        <Link to="/privacy#gegevens" className={link}>
          Adres en bedrijfsgegevens
        </Link>
        <Link to="/beheer" className={`${link} text-sm`} rel="nofollow">
          Inloggen
        </Link>
      </nav>
    </div>
  </footer>
);

export default Footer;

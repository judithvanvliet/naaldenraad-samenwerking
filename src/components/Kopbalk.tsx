import { BEDRIJF } from "@/lib/inhoud";

export const InstagramIcoon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.8" />
  </svg>
);

const menuLink = "inline-flex min-h-[44px] items-center no-underline";

const Kopbalk = () => (
  <header className="bg-roze px-6 pt-4">
    <div className="mx-auto flex max-w-pagina flex-wrap items-center justify-between gap-3">
      <span className="text-sm uppercase tracking-[0.08em] text-aubergine">Naailessen in Noordwijk · vanaf januari</span>
      <nav aria-label="Hoofdmenu" className="flex flex-wrap gap-x-6 gap-y-1 font-bold">
        <a href="#lessen" className={`${menuLink} text-aubergine`}>Lessen</a>
        <a href="#over" className={`${menuLink} text-aubergine`}>Over Judith</a>
        <a href="#aanmelden" className={`${menuLink} text-magenta`}>Aanmelden</a>
      </nav>
      <a href={BEDRIJF.instagramUrl} className={`${menuLink} gap-2 text-[0.9375rem] text-aubergine`} rel="noopener noreferrer">
        <InstagramIcoon />
        <span>{BEDRIJF.instagramNaam}</span>
      </a>
    </div>
  </header>
);

export default Kopbalk;

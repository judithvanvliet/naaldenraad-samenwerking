import { BOEKEN_ZICHTBAAR } from "@/lib/config";
import { BEDRIJF } from "@/lib/inhoud";

export const InstagramIcoon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <circle cx="17.5" cy="6.5" r="0.8" />
  </svg>
);

// Donkere balk (zelfde kleur als de footer). Witte tekst en een witte focusrand: de globale magenta
// focusrand en hover-kleur (aubergine) zijn op deze achtergrond niet zichtbaar.
const menuLink =
  "inline-flex min-h-[44px] items-center no-underline text-white hover:text-roze hover:underline focus-visible:outline-white";

const Kopbalk = () => (
  <header className="bg-aubergine px-6 py-2">
    <div className="mx-auto flex max-w-pagina flex-wrap items-center justify-between gap-3">
      <span className="text-sm uppercase tracking-[0.08em] text-footertekst">Naailessen in Noordwijk · vanaf januari</span>
      <nav aria-label="Hoofdmenu" className="flex flex-wrap items-center gap-x-6 gap-y-1 font-bold">
        <a href="#lessen" className={menuLink}>Lessen</a>
        <a href="#over" className={menuLink}>Over Judith</a>
        {BOEKEN_ZICHTBAAR && <a href="/boeken" className={menuLink}>Agenda en boeken</a>}
        <a href="/account" className={menuLink}>Inloggen</a>
        <a
          href="#aanmelden"
          className="inline-flex min-h-[44px] items-center rounded-full bg-magenta px-[1.1rem] text-white no-underline hover:bg-white hover:text-magenta focus-visible:outline-white"
        >
          Aanmelden
        </a>
      </nav>
      <a href={BEDRIJF.instagramUrl} className={`${menuLink} gap-2 text-[0.9375rem]`} rel="noopener noreferrer">
        <InstagramIcoon />
        <span>{BEDRIJF.instagramNaam}</span>
      </a>
    </div>
  </header>
);

export default Kopbalk;

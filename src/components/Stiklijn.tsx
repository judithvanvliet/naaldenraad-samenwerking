// Speelse stiklijn (idee Judith, 13-11): gestippelde naden op de overgang tussen twee secties en twee naden
// langs de linkerrand. Puur decoratief, dus verborgen voor schermlezers en niet klikbaar.

const steek = "rgba(76, 56, 69, 0.55)"; // aubergine #4C3845, iets transparant
const horizontaal = `repeating-linear-gradient(90deg, ${steek} 0 12px, transparent 12px 22px)`;
const verticaal = `repeating-linear-gradient(180deg, ${steek} 0 12px, transparent 12px 22px)`;

/** Twee naden over de volle breedte, 16 px boven en onder de sectiegrens. Zet tussen twee secties. */
export const Naad = () => (
  <div aria-hidden="true" className="pointer-events-none relative z-10 h-0">
    <div className="absolute inset-x-0 -top-4 h-[1.5px]" style={{ backgroundImage: horizontaal }} />
    <div className="absolute inset-x-0 top-4 h-[1.5px]" style={{ backgroundImage: horizontaal }} />
  </div>
);

/** Twee verticale naden langs de linkerrand van de pagina. Alleen op brede schermen, waar de marge ruimte biedt. */
export const Zijnaad = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden xl:block">
    <div className="absolute inset-y-0 left-6 w-[1.5px]" style={{ backgroundImage: verticaal }} />
    <div className="absolute inset-y-0 left-12 w-[1.5px]" style={{ backgroundImage: verticaal }} />
  </div>
);

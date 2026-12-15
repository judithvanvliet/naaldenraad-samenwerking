import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { onthoudenCode } from "@/lib/boeken";
import { useCursussen } from "@/lib/cursusteksten";
import { cn } from "@/lib/utils";

const regel =
  "flex min-h-[44px] w-full cursor-pointer items-center rounded-xl border-0 bg-transparent px-3 text-left font-semibold text-aubergine no-underline hover:bg-roze";

/** Menu op de telefoon voor de boekpagina's en het account: de keuzes van de boekpagina en de cursussen in een submenu. */
const Klantmenu = () => {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(false);
  const vak = useRef<HTMLDivElement>(null);
  const knop = useRef<HTMLButtonElement>(null);
  const plek = useLocation();
  const cursussen = useCursussen();
  const code = onthoudenCode();

  // Een keuze gemaakt: menu dicht.
  useEffect(() => setOpen(false), [plek]);

  useEffect(() => {
    if (!open) return;
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      knop.current?.focus();
    };
    const tik = (e: PointerEvent) => {
      if (!vak.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", toets);
    document.addEventListener("pointerdown", tik);
    return () => {
      document.removeEventListener("keydown", toets);
      document.removeEventListener("pointerdown", tik);
    };
  }, [open]);

  return (
    <div ref={vak} className="relative md:hidden">
      <button
        ref={knop}
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="klantmenu"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-white text-aubergine"
      >
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 20 20" fill="none">
          <path d={open ? "M5 5l10 10M15 5L5 15" : "M3 5h14M3 10h14M3 15h14"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <nav
          id="klantmenu"
          aria-label="Menu"
          className="absolute left-0 top-full z-30 mt-2 flex max-h-[75vh] w-[min(20rem,calc(100vw-2rem))] flex-col gap-1 overflow-y-auto rounded-2xl bg-white p-2 shadow-lg ring-1 ring-roze"
        >
          <Link to="/boeken" className={regel}>Les boeken</Link>
          <Link to="/boeken?deel=kaart" className={regel}>Strippenkaart kopen</Link>
          <Link to="/boeken?deel=cursus" className={regel}>Cursus kopen</Link>
          <hr className="my-1 border-roze" />
          <button type="button" aria-expanded={sub} aria-controls="klantmenu-cursussen" onClick={() => setSub((s) => !s)} className={cn(regel, "justify-between")}>
            Cursussen en lessen
            <span aria-hidden="true" className={cn("transition-transform", sub && "rotate-180")}>▾</span>
          </button>
          {sub && (
            <ul id="klantmenu-cursussen" className="m-0 ml-3 flex list-none flex-col border-l-2 border-roze p-0 pl-2">
              {cursussen.map((c) => (
                <li key={c.id}>
                  <Link to={`/cursussen?naar=${c.id}`} className={cn(regel, "font-normal")}>{c.titel}</Link>
                </li>
              ))}
            </ul>
          )}
          <hr className="my-1 border-roze" />
          {code && <Link to={`/mijn/${code}`} className={regel}>Mijn lessen</Link>}
          <Link to="/account" className={regel}>Mijn account</Link>
          <Link to="/" reloadDocument className={regel}>Naar de site</Link>
        </nav>
      )}
    </div>
  );
};

export default Klantmenu;

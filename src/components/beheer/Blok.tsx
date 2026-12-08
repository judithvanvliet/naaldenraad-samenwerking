import { useCallback, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

// Een blok op het dashboard van het beheer: een kop die het blok opent en sluit, met een korte uitleg eronder.
// De inhoud wordt pas gemaakt (en geladen) als het blok open staat, zodat het dashboard snel opent.

const OPSLAG = "nr-beheer-open";

/** Welke blokken open staan, onthouden op dit apparaat. Nieuw apparaat: de standaard. */
export function useOpenBlokken(standaard: string[]) {
  const [open, setOpen] = useState<string[]>(() => {
    try {
      const w = JSON.parse(localStorage.getItem(OPSLAG) ?? "null");
      return Array.isArray(w) ? w.filter((x): x is string => typeof x === "string") : standaard;
    } catch {
      return standaard;
    }
  });
  const bewaar = useCallback((wijzig: (oud: string[]) => string[]) => {
    setOpen((oud) => {
      const lijst = wijzig(oud);
      try {
        localStorage.setItem(OPSLAG, JSON.stringify(lijst));
      } catch {
        /* privévenster zonder opslag: dan alleen voor deze keer */
      }
      return lijst;
    });
  }, []);
  const wissel = (id: string) => bewaar((oud) => (oud.includes(id) ? oud.filter((x) => x !== id) : [...oud, id]));
  /** Opent het blok (als het dicht was) en scrolt ernaartoe. */
  const ga = (id: string) => {
    bewaar((oud) => (oud.includes(id) ? oud : [...oud, id]));
    requestAnimationFrame(() => {
      const el = document.getElementById(`blok-${id}`);
      const rustig = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el?.scrollIntoView({ behavior: rustig ? "auto" : "smooth", block: "start" });
      el?.querySelector<HTMLButtonElement>("h2 button")?.focus({ preventScroll: true });
    });
  };
  return { open, wissel, ga, alleDicht: () => bewaar(() => []) };
}

const Blok = ({
  id,
  titel,
  uitleg,
  samenvatting,
  open,
  onWissel,
  children,
}: {
  id: string;
  titel: string;
  uitleg: string;
  /** Korte stand naast de titel, ook als het blok dicht is (bijvoorbeeld "3 lessen deze week"). */
  samenvatting?: ReactNode;
  open: boolean;
  onWissel: () => void;
  children: ReactNode;
}) => (
  <section
    id={`blok-${id}`}
    aria-labelledby={`blokkop-${id}`}
    className={cn("min-w-0 scroll-mt-24 rounded-[20px] bg-white", open && "lg:col-span-2")}
  >
    <h2 id={`blokkop-${id}`} className="m-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`blokinhoud-${id}`}
        aria-labelledby={`bloktitel-${id}`}
        aria-describedby={`blokuitleg-${id}`}
        onClick={onWissel}
        className="flex w-full cursor-pointer items-start justify-between gap-4 rounded-[20px] border-0 bg-transparent p-5 text-left sm:p-6"
        style={{ font: "inherit" }}
      >
        <span className="flex min-w-0 flex-col gap-1">
          <span id={`bloktitel-${id}`} className="font-kop text-[1.5rem] font-medium leading-tight text-aubergine">{titel}</span>
          <span id={`blokuitleg-${id}`} className="flex flex-col gap-1">
            <span className="text-[0.9375rem] font-normal text-gedempt">{uitleg}</span>
            {samenvatting && <span className="text-[0.9375rem] font-semibold text-magenta">{samenvatting}</span>}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-aubergine text-aubergine transition-transform",
            open && "rotate-180",
          )}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M3 6l5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
    </h2>
    {open && (
      <div id={`blokinhoud-${id}`} className="border-t border-roze px-5 pb-6 pt-5 sm:px-6">
        {children}
      </div>
    )}
  </section>
);

export default Blok;

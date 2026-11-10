import { useCallback, useEffect, useRef, useState } from "react";
import { leesVlag, zetVlag } from "@/lib/opslag";

const VLAG = "nr-startscherm-gezien";
const MAX_DUUR_MS = 9000;

function moetTonen(): boolean {
  if (typeof window === "undefined") return false;
  const minderBeweging = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  return !minderBeweging && !leesVlag(VLAG);
}

/** Logo-animatie, alleen bij het eerste bezoek. Gedempt, max. 9 s, met Overslaan. */
const Startscherm = () => {
  const [zichtbaar, setZichtbaar] = useState(moetTonen);
  const knopRef = useRef<HTMLButtonElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const sluit = useCallback(() => setZichtbaar(false), []);

  useEffect(() => {
    if (!zichtbaar) return;
    zetVlag(VLAG);
    knopRef.current?.focus();
    const timer = window.setTimeout(sluit, MAX_DUUR_MS);
    const opToets = (e: KeyboardEvent) => {
      if (e.key === "Escape") sluit();
    };
    window.addEventListener("keydown", opToets);
    const v = videoRef.current;
    if (v) {
      v.muted = true;
      v.play().catch(() => sluit());
    }
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", opToets);
    };
  }, [zichtbaar, sluit]);

  if (!zichtbaar) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welkom bij Naald&Raad"
      className="fixed inset-0 z-50 flex items-center justify-center bg-roze p-6"
    >
      <video
        ref={videoRef}
        src="/logo-animatie.mp4"
        muted
        playsInline
        autoPlay
        preload="auto"
        onEnded={sluit}
        onError={sluit}
        aria-label="Naald&Raad: de naald rijgt de draad door het logo"
        className="block h-auto w-full max-w-pagina"
      />
      <button
        ref={knopRef}
        type="button"
        onClick={sluit}
        className="absolute bottom-6 right-6 min-h-[44px] cursor-pointer rounded-full border-[1.5px] border-aubergine bg-transparent px-5 font-semibold text-aubergine hover:bg-aubergine hover:text-white"
      >
        Overslaan
      </button>
    </div>
  );
};

export default Startscherm;

import { useCallback, useEffect, useRef, useState } from "react";
import { fotoUrl } from "@/lib/lesblokken";
import { useSitefotos, type Sitefoto } from "@/lib/sitefotos";
import { cn } from "@/lib/utils";

// Opmaak kiest zichzelf: 1 foto breed, 2 of 3 naast elkaar, 4 of meer als carrousel (geen autoplay).

const Foto = ({ foto, className }: { foto: Sitefoto; className?: string }) => (
  <img
    src={fotoUrl(foto.foto_pad)}
    alt={foto.foto_alt}
    loading="lazy"
    width={1600}
    height={1067}
    className={cn("block aspect-[3/2] h-auto w-full rounded-2xl object-cover", className)}
  />
);

const pijl =
  "inline-flex h-11 w-11 flex-none cursor-pointer items-center justify-center rounded-full border-[1.5px] border-aubergine bg-white text-xl font-bold text-aubergine hover:bg-aubergine hover:text-white aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-white aria-disabled:hover:text-aubergine";

const Carrousel = ({ fotos }: { fotos: Sitefoto[] }) => {
  const spoor = useRef<HTMLUListElement>(null);
  const [begin, setBegin] = useState(true);
  const [eind, setEind] = useState(false);

  const meet = useCallback(() => {
    const el = spoor.current;
    if (!el) return;
    setBegin(el.scrollLeft <= 4);
    setEind(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    meet();
    window.addEventListener("resize", meet);
    return () => window.removeEventListener("resize", meet);
  }, [meet]);

  const schuif = (richting: -1 | 1) => {
    if (richting === -1 ? begin : eind) return; // aria-disabled i.p.v. disabled: de focus blijft op de knop
    const el = spoor.current;
    const eerste = el?.firstElementChild as HTMLElement | null;
    if (!el || !eerste) return;
    const stap = eerste.offsetWidth + 20; // gap-5
    const rustig = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: richting * stap, behavior: rustig ? "auto" : "smooth" });
  };

  return (
    <div role="region" aria-roledescription="carrousel" aria-label="Foto's, scroll opzij voor meer" className="flex flex-col gap-3">
      <ul
        ref={spoor}
        onScroll={meet}
        tabIndex={0}
        className="m-0 flex list-none snap-x snap-mandatory gap-5 overflow-x-auto p-0 [scrollbar-width:none] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-magenta [&::-webkit-scrollbar]:hidden"
      >
        {fotos.map((f, i) => (
          <li
            key={f.id}
            className="w-[85%] flex-none snap-start sm:w-[calc((100%-1.25rem)/2)] lg:w-[calc((100%-2.5rem)/3)]"
          >
            <span className="sr-only">Foto {i + 1} van {fotos.length}: </span>
            <Foto foto={f} />
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-3">
        <button type="button" onClick={() => schuif(-1)} aria-disabled={begin} aria-label="Vorige foto's" className={pijl}>
          ‹
        </button>
        <button type="button" onClick={() => schuif(1)} aria-disabled={eind} aria-label="Volgende foto's" className={pijl}>
          ›
        </button>
      </div>
    </div>
  );
};

const Fotostrook = () => {
  const stand = useSitefotos();

  if (stand.status === "laden") {
    return (
      <div aria-hidden="true" className="grid gap-5 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className="aspect-[3/2] rounded-2xl bg-roze motion-safe:animate-pulse" />
        ))}
      </div>
    );
  }
  if (stand.status === "fout" || stand.fotos.length === 0) return null;

  const { fotos } = stand;
  if (fotos.length >= 4) return <Carrousel fotos={fotos} />;
  if (fotos.length === 1) return <Foto foto={fotos[0]} className="mx-auto max-w-[760px]" />;
  return (
    <ul className={cn("m-0 grid list-none gap-5 p-0", fotos.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
      {fotos.map((f) => (
        <li key={f.id}>
          <Foto foto={f} />
        </li>
      ))}
    </ul>
  );
};

export default Fotostrook;

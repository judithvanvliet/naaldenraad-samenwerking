import { useEffect } from "react";

/** Zet tijdelijk <meta name="robots" content="noindex, nofollow"> en een paginatitel. */
export function useNoindex(titel: string) {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const oudeTitel = document.title;
    document.title = titel;
    return () => {
      meta.remove();
      document.title = oudeTitel;
    };
  }, [titel]);
}

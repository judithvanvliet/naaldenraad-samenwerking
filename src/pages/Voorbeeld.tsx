import { lazy, Suspense, useEffect, useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useNoindex } from "@/lib/noindex";
import Index from "./Index";
import NotFound from "./NotFound";

// /beheer/voorbeeld (alleen in de teaserstand): de volledige site, zichtbaar voor ingelogde beheerders.
// Een eigen MemoryRouter, zodat links binnen de site (zoals /privacy) in het voorbeeld blijven.
const Privacy = lazy(() => import("./Privacy"));

const NaarBeheer = () => {
  useEffect(() => {
    window.location.assign("/beheer");
  }, []);
  return null;
};

const Voorbeeld = () => {
  useNoindex("Voorbeeld – Naald&Raad");
  const [toegang, setToegang] = useState<boolean | null>(null);

  useEffect(() => {
    let actief = true;
    supabase.rpc("ben_ik_beheerder").then(({ data, error }) => {
      if (actief) setToegang(!error && data === true);
    });
    return () => {
      actief = false;
    };
  }, []);

  if (toegang === null) return <div className="min-h-screen bg-creme" />;
  if (!toegang) return <NaarBeheer />;

  return (
    <>
      <div role="note" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-magenta px-4 py-2 text-center text-sm font-semibold text-white">
        <span>Voorbeeld: zo ziet de site eruit na de livegang. Bezoekers zien nu nog de teaser.</span>
        <a href="/beheer" className="text-white underline">Terug naar beheer</a>
      </div>
      <MemoryRouter initialEntries={["/"]}>
        <Suspense fallback={<div className="min-h-screen bg-creme" />}>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/beheer" element={<NaarBeheer />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </MemoryRouter>
    </>
  );
};

export default Voorbeeld;

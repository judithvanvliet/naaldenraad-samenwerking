import { lazy, Suspense } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Alles behalve de landingspagina apart laden: de landingspagina blijft licht (geen supabase-js in de hoofdbundel).
const Beheer = lazy(() => import("./pages/Beheer"));
const Privacy = lazy(() =>
  import.meta.env.VITE_PROEF === "true" ? import("./proef/Privacy") : import("./pages/Privacy"),
);
const Inloggen = lazy(() => import("./pages/Inloggen"));
const Registreren = lazy(() => import("./pages/Registreren"));
const WachtwoordVergeten = lazy(() => import("./pages/WachtwoordVergeten"));
const WachtwoordNieuw = lazy(() => import("./pages/WachtwoordNieuw"));
const Account = lazy(() => import("./pages/Account"));
const Factuur = lazy(() => import("./pages/Factuur"));
// Boeken en betalen: alleen bereikbaar via het eigen adres, nog niet gelinkt vanaf de site.
const Boeken = lazy(() => import("./pages/Boeken"));
const Betalen = lazy(() => import("./pages/Betalen"));
const MijnLessen = lazy(() => import("./pages/MijnLessen"));
const Cursussen = lazy(() => import("./pages/Cursussen"));

// Proefversie voor Judith (vite build --mode proef): staat in een submap op GitHub Pages, dus routes achter een #,
// met een vaste balk bovenaan, en de startpagina is de agenda.
const PROEF = import.meta.env.VITE_PROEF === "true";
const Router = PROEF ? HashRouter : BrowserRouter;
const ProefBalk = PROEF ? lazy(() => import("./proef/Balk")) : null;
const SiteLessen = PROEF ? lazy(() => import("./proef/SiteLessen")) : null;

const App = () => (
  <Router>
    <Suspense fallback={<div className="min-h-screen bg-creme" />}>
      {ProefBalk && <ProefBalk />}
      <Routes>
        <Route path="/" element={PROEF ? <Navigate to="/boeken" replace /> : <Index />} />
        <Route path="/beheer" element={<Beheer />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/inloggen" element={<Inloggen />} />
        <Route path="/registreren" element={<Registreren />} />
        <Route path="/wachtwoord-vergeten" element={<WachtwoordVergeten />} />
        <Route path="/wachtwoord-nieuw" element={<WachtwoordNieuw />} />
        <Route path="/account" element={<Account />} />
        <Route path="/account/factuur/:nummer" element={<Factuur />} />
        <Route path="/cursussen" element={<Cursussen />} />
        <Route path="/boeken" element={<Boeken />} />
        <Route path="/boeken/betalen/:id" element={<Betalen />} />
        <Route path="/mijn/:code" element={<MijnLessen />} />
        {SiteLessen && <Route path="/site-lessen" element={<SiteLessen />} />}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  </Router>
);

export default App;

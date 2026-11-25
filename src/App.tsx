import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Beheer en privacy apart laden: de landingspagina blijft licht (geen supabase-js in de hoofdbundel).
const Beheer = lazy(() => import("./pages/Beheer"));
const Privacy = lazy(() => import("./pages/Privacy"));
// Boeken en betalen (demo): alleen bereikbaar via het eigen adres, nog niet gelinkt vanaf de site.
const Boeken = lazy(() => import("./pages/Boeken"));
const Betalen = lazy(() => import("./pages/Betalen"));
const MijnLessen = lazy(() => import("./pages/MijnLessen"));

const App = () => (
  <BrowserRouter>
    <Suspense fallback={<div className="min-h-screen bg-creme" />}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/beheer" element={<Beheer />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/boeken" element={<Boeken />} />
        <Route path="/boeken/betalen/:id" element={<Betalen />} />
        <Route path="/mijn/:code" element={<MijnLessen />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

export default App;

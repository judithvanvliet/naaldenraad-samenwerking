import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";

// Beheer apart laden: de landingspagina blijft licht (geen supabase-js in de hoofdbundel).
const Beheer = lazy(() => import("./pages/Beheer"));

const App = () => (
  <BrowserRouter>
    <Suspense fallback={<div className="min-h-screen bg-creme" />}>
      <Routes>
        <Route path="/" element={<Index />} />
        <Route path="/beheer" element={<Beheer />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  </BrowserRouter>
);

export default App;

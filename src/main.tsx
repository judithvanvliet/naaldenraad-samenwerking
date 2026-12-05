import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";

// VITE_TEASER=true (alleen productie, zie netlify.toml): naaldenraad.nl toont tijdelijk één teaserpagina
// op elk pad, behalve /beheer (inloggen) en /beheer/voorbeeld (de volledige site, alleen voor ingelogde
// beheerders). Vite vult de waarde bij het bouwen in.
const root = createRoot(document.getElementById("root")!);

if (import.meta.env.VITE_TEASER === "true") {
  const pad = window.location.pathname.replace(/\/+$/, "");
  if (pad === "/beheer/voorbeeld") {
    // Voorbeeld heeft een eigen (geheugen)router; niet in een BrowserRouter zetten.
    import("./pages/Voorbeeld").then(({ default: Voorbeeld }) => root.render(<Voorbeeld />));
  } else {
    const pagina = pad === "/beheer" ? import("./pages/Beheer") : import("./pages/Teaser");
    pagina.then(({ default: Pagina }) =>
      root.render(
        <BrowserRouter>
          <Pagina />
        </BrowserRouter>,
      ),
    );
  }
} else if (import.meta.env.VITE_PROEF === "true") {
  // Proefversie: eerst de nagebootste opslag aanzetten, dan pas de site laden.
  import("./proef/fetch").then(({ installeer }) => {
    installeer();
    import("./App.tsx").then(({ default: App }) => root.render(<App />));
  });
} else {
  import("./App.tsx").then(({ default: App }) => root.render(<App />));
}

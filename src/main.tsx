import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";

// VITE_TEASER=true (alleen productie, zie netlify.toml): naaldenraad.nl toont tijdelijk één teaserpagina
// op elk pad, behalve /beheer (inloggen) en /beheer/voorbeeld (de volledige site, alleen voor ingelogde
// beheerders). Vite vult de waarde bij het bouwen in.
const root = createRoot(document.getElementById("root")!);

if (import.meta.env.VITE_TEASER === "true") {
  const pad = window.location.pathname.replace(/\/+$/, "");
  const pagina = pad === "/beheer"
    ? import("./pages/Beheer")
    : pad === "/beheer/voorbeeld"
      ? import("./pages/Voorbeeld")
      : import("./pages/Teaser");
  pagina.then(({ default: Pagina }) =>
    root.render(
      <BrowserRouter>
        <Pagina />
      </BrowserRouter>,
    ),
  );
} else {
  import("./App.tsx").then(({ default: App }) => root.render(<App />));
}

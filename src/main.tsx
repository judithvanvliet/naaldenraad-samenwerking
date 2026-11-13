import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";

// VITE_TEASER=true (alleen productie, zie netlify.toml): naaldenraad.nl toont tijdelijk één teaserpagina
// op elk pad, behalve /beheer (inloggen voor Judith). Vite vult de waarde bij het bouwen in, zodat de
// volledige site niet in de bundel komt.
const root = createRoot(document.getElementById("root")!);

if (import.meta.env.VITE_TEASER === "true") {
  const pagina = window.location.pathname.replace(/\/+$/, "") === "/beheer"
    ? import("./pages/Beheer")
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

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig(({ mode }) => {
  // `vite build --mode proef`: klikbare proefversie voor Judith zonder database.
  // De Supabase-client wordt vervangen door een nagebootste versie in de browser (src/proef), en de site
  // komt in de submap /proef/ van samenwerking.naaldenraad.nl. Geen sleutels, geen verbinding met Supabase.
  const proef = mode === "proef";
  return {
    server: { host: "::", port: 8080 },
    base: proef ? "/proef/" : "/",
    build: proef ? { outDir: "dist-proef", emptyOutDir: true } : undefined,
    plugins: [react()],
    define: proef
      ? {
          "import.meta.env.VITE_PROEF": JSON.stringify("true"),
          "import.meta.env.VITE_SUPABASE_URL": JSON.stringify("https://proef.invalid"),
          "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify("proef"),
          "import.meta.env.VITE_TURNSTILE_SITE_KEY": JSON.stringify(""),
          "import.meta.env.VITE_TEASER": JSON.stringify("false"),
        }
      : undefined,
    resolve: {
      alias: [
        ...(proef ? [{ find: "@/integrations/supabase/client", replacement: path.resolve(__dirname, "./src/proef/client.ts") }] : []),
        { find: "@", replacement: path.resolve(__dirname, "./src") },
      ],
    },
  };
});

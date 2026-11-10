import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        roze: "#E6CECB",
        magenta: "#A31866",
        aubergine: "#4C3845",
        oudroze: "#B7819A",
        creme: "#FBF5F3",
        gedempt: "#6E5A66",
        fout: "#8A1240",
        footertekst: "#F3E6E4",
      },
      fontFamily: {
        kop: ["'Archivo Narrow'", "'Arial Narrow'", "sans-serif"],
        tekst: ["'Nunito Sans'", "'Avenir Next'", "Arial", "sans-serif"],
      },
      maxWidth: { pagina: "1100px" },
    },
  },
  plugins: [],
} satisfies Config;

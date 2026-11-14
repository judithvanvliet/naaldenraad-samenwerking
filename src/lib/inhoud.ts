import fotoLes from "@/assets/foto-les.webp";
import fotoWerk from "@/assets/foto-werk.webp";
import fotoJudith from "@/assets/foto-judith.webp";

// Centrale plek voor gegevens die nog van Judith moeten komen.
// Zie README, "Placeholders". Niets verzinnen: vervang alleen met aangeleverde gegevens.

export const BEDRIJF = {
  naam: "Naald&Raad",
  eigenaar: "Judith van Vliet",
  vestigingsadres: "Noordwijk",
  kvk: "57328145",
  email: "info@naaldenraad.nl",
  instagramUrl: "https://www.instagram.com/naald.en.raad/",
  instagramNaam: "@naald.en.raad",
  websiteJudith: "https://judithvanvliet.nl",
};

// Foto's: zet hier een import zodra Judith ze aanlevert (bijv. import fotoLes from "@/assets/foto-les.webp").
// Zolang de waarde null is, toont de site een neutraal vlak in huisstijl.
export const FOTOS: Record<"les" | "werk" | "judith", { src: string | null; alt: string; placeholder: string }> = {
  les: { src: fotoLes, alt: "Blauwe stof onder de naaivoet van een naaimachine", placeholder: "[FOTO les aan de naaitafel]" },
  werk: {
    src: fotoWerk,
    alt: "Een klosje garen voor een stapel stoffen, met spelden, een tornmesje en een meetlint",
    placeholder: "[FOTO detail van eigen werk]",
  },
  judith: { src: fotoJudith, alt: "Judith van Vliet", placeholder: "[FOTO Judith]" },
};

export const INTERESSES = ["De basis", "Eigen project", "Upcycling", "Kids Studio"] as const;
export type Interesse = (typeof INTERESSES)[number];

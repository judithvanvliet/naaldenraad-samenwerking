// Centrale plek voor gegevens die nog van Judith moeten komen.
// Zie README, "Placeholders". Niets verzinnen: vervang alleen met aangeleverde gegevens.

export const BEDRIJF = {
  naam: "Naald&Raad",
  eigenaar: "Judith van Vliet",
  vestigingsadres: "[ADRES]",
  kvk: "[KVK]",
  email: "info@naaldenraad.nl",
  instagramUrl: "https://www.instagram.com/naald.en.raad/",
  instagramNaam: "@naald.en.raad",
  websiteJudith: "https://judithvanvliet.nl",
};

// Foto's: zet hier een import zodra Judith ze aanlevert (bijv. import fotoLes from "@/assets/foto-les.webp").
// Zolang de waarde null is, toont de site een neutraal vlak in huisstijl.
export const FOTOS: Record<"les" | "werk" | "judith", { src: string | null; alt: string; placeholder: string }> = {
  les: { src: null, alt: "Les aan de naaitafel", placeholder: "[FOTO les aan de naaitafel]" },
  werk: { src: null, alt: "Detail van eigen werk", placeholder: "[FOTO detail van eigen werk]" },
  judith: { src: null, alt: "Judith van Vliet", placeholder: "[FOTO Judith]" },
};

export const INTERESSES = ["De basis", "Eigen project", "Upcycling", "Kids Studio"] as const;
export type Interesse = (typeof INTERESSES)[number];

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

// Foto van Judith: zet hier een andere import als die verandert.
// Zolang de waarde null is, toont de site een neutraal vlak in huisstijl.
// De fotostrook onder de lessen staat in de database (tabel sitefotos, beheer in /beheer).
// foto-les.webp en foto-werk.webp in src/assets zijn alleen nog de bron voor scripts/startfotos.sh.
export const FOTOS: Record<"judith", { src: string | null; alt: string; placeholder: string }> = {
  judith: { src: fotoJudith, alt: "Judith van Vliet", placeholder: "[FOTO Judith]" },
};

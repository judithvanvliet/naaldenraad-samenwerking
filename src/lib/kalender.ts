import { dag } from "@/lib/boeken";

// Gedeeld door de kalender in het beheer en de agenda voor klanten: dagen in Nederlandse tijd en de kleur per soort.

export const DAG_MS = 86_400_000;
export const WEEKDAGEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];

const sleutelFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" });
const maandFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", month: "long", year: "numeric" });
const kortFmt = new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", day: "numeric", month: "long" });

/** De kalenderdag in Nederland als jjjj-mm-dd. */
export const sleutel = (d: Date | string) => sleutelFmt.format(new Date(d));
/** Een dag als tekst ("woensdag 13 januari"); twaalf uur 's middags valt in Nederland altijd op dezelfde dag. */
export const dagTekst = (s: string) => dag(`${s}T12:00:00Z`);
/** "13 januari", voor de kop van een week. */
export const dagMaand = (s: string) => kortFmt.format(new Date(`${s}T12:00:00Z`));
/** "januari 2027" bij de maand waar deze dag in valt. */
export const maandTitel = (s: string) => maandFmt.format(new Date(`${s}T12:00:00Z`));
export const plusDagen = (s: string, n: number) => new Date(Date.parse(`${s}T12:00:00Z`) + n * DAG_MS).toISOString().slice(0, 10);
export const maandagVan = (s: string) => plusDagen(s, -((new Date(`${s}T12:00:00Z`).getUTCDay() + 6) % 7));
export const eersteVanMaand = (s: string) => `${s.slice(0, 7)}-01`;
/** De eerste dag van de maand, `stap` maanden verder. */
export const plusMaanden = (s: string, stap: number) =>
  new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1 + stap, 1)).toISOString().slice(0, 10);

export type LesSoort = "volwassenen" | "kinderen" | "cursus" | "afgezegd";
export const STIJL: Record<LesSoort, { naam: string; blok: string; stip: string }> = {
  volwassenen: { naam: "Volwassenen", blok: "border border-aubergine bg-aubergine text-white", stip: "bg-aubergine" },
  kinderen: { naam: "Kinderen", blok: "border border-magenta bg-magenta text-white", stip: "bg-magenta" },
  cursus: { naam: "Cursus", blok: "border border-aubergine bg-roze text-aubergine", stip: "border border-aubergine bg-roze" },
  afgezegd: { naam: "Afgezegd", blok: "border border-dashed border-gedempt bg-white text-gedempt line-through", stip: "border border-dashed border-gedempt bg-white" },
};

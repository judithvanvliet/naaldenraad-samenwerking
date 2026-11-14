// Draaien: npx deno test supabase/functions/aanmelden/interesses.test.ts
import { leesInteresses, toetsInteresses } from "./interesses.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

const ZICHTBAAR = ["De basis", "Werken aan je eigen project", "Kids Studio"];

Deno.test("vormcontrole", () => {
  gelijk(leesInteresses([]), [], "leeg mag");
  gelijk(leesInteresses(["De basis", "De basis"]), ["De basis"], "ontdubbeld");
  gelijk(leesInteresses("De basis"), null, "geen array");
  gelijk(leesInteresses([1]), null, "geen string");
  gelijk(leesInteresses([""]), null, "lege string");
  gelijk(leesInteresses(["a".repeat(41)]), null, "te lang");
  gelijk(leesInteresses(["a", "b", "c", "d", "e", "f", "g"]), null, "meer dan 6");
});

Deno.test("geldige titel van een zichtbaar blok: ok", () => {
  gelijk(toetsInteresses(["Werken aan je eigen project"], ZICHTBAAR), { ok: true, interesses: ["Werken aan je eigen project"] }, "ok");
  gelijk(toetsInteresses([], ZICHTBAAR), { ok: true, interesses: [] }, "geen keuze");
});

Deno.test("onbekende titel: ongeldig", () => {
  gelijk(toetsInteresses(["Breien"], ZICHTBAAR), { ok: false }, "onbekend");
});

Deno.test("uitgezet blok (Upcycling staat niet in de zichtbare lijst): ongeldig", () => {
  gelijk(toetsInteresses(["Upcycling"], ZICHTBAAR), { ok: false }, "uitgezet");
});

Deno.test("blokken niet op te halen: aanmelding gaat door zonder interesses", () => {
  gelijk(toetsInteresses(["De basis"], null), { ok: true, interesses: [] }, "storing");
});

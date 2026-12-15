// Draaien: npx deno test supabase/functions/betaling-starten/invoer.test.ts
import { accountAdres, isBot, leesInlogtoken, leesStartInvoer } from "./invoer.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

const ID = "00000000-0000-0000-0000-0000000000B1";
const basis = { soort: "losse_les", id: ID, voornaam: " Anna ", email: " Anna@Example.nl ", token: "tok" };

Deno.test("geldige invoer wordt schoongemaakt", () => {
  gelijk(leesStartInvoer(basis), {
    soort: "losse_les", id: ID.toLowerCase(), voornaam: "Anna", token: "tok",
  }, "schoon, en het e-mailadres uit de browser telt niet mee");
  gelijk(leesStartInvoer({ ...basis, soort: "strippenkaart" })?.soort, "strippenkaart", "kaart");
  gelijk(leesStartInvoer({ ...basis, soort: "cursus" })?.soort, "cursus", "cursus");
});

Deno.test("ongeldige invoer wordt geweigerd", () => {
  gelijk(leesStartInvoer({ ...basis, soort: "webshop" }), null, "onbekende soort");
  gelijk(leesStartInvoer({ ...basis, id: "1; drop table" }), null, "geen uuid");
  gelijk(leesStartInvoer({ ...basis, voornaam: "" }), null, "lege naam");
  gelijk(leesStartInvoer({ ...basis, voornaam: "a".repeat(61) }), null, "te lange naam");
  gelijk(leesStartInvoer({ ...basis, voornaam: "An\nna" }), null, "stuurteken in naam");
  gelijk(leesStartInvoer({ ...basis, token: "" }), null, "zonder Turnstile");
  gelijk(leesStartInvoer({ ...basis, token: "x".repeat(2049) }), null, "te lang token");
  gelijk(leesStartInvoer({ ...basis, bedrag_cent: 1 })?.soort, "losse_les", "een bedrag uit de browser wordt genegeerd");
});

Deno.test("kortingscode alleen bij een losse les, schoongemaakt", () => {
  gelijk(leesStartInvoer({ ...basis, code: " abcd-efgh " })?.code, "ABCDEFGH", "spaties, streepje en kleine letters");
  gelijk(leesStartInvoer({ ...basis, code: "" })?.code, undefined, "leeg veld is geen code");
  gelijk(leesStartInvoer({ ...basis, soort: "strippenkaart", code: "ABCDEFGH" }), null, "niet bij een strippenkaart");
  gelijk(leesStartInvoer({ ...basis, code: "ABC'; --" }), null, "vreemde tekens");
  gelijk(leesStartInvoer({ ...basis, code: "A".repeat(21) }), null, "te lang");
});

Deno.test("boeken alleen met een bevestigd account", () => {
  gelijk(leesInlogtoken(null), null, "geen kop");
  gelijk(leesInlogtoken("Bearer "), null, "leeg token");
  gelijk(leesInlogtoken("Basic abcdefghijklmnopqrstuvwxyz"), null, "andere soort kop");
  gelijk(leesInlogtoken("Bearer abcdefghijklmnopqrst.uvw-x_y"), "abcdefghijklmnopqrst.uvw-x_y", "token");
  gelijk(accountAdres(null), { code: "niet_ingelogd" }, "niet ingelogd");
  gelijk(accountAdres({ email: "Anna@Example.nl", email_confirmed_at: null }), { code: "account_niet_bevestigd" }, "niet bevestigd");
  gelijk(accountAdres({ email: "Anna@Example.nl", email_confirmed_at: "2026-12-15" }), { email: "anna@example.nl" }, "bevestigd");
});

Deno.test("honeypot", () => {
  gelijk(isBot({ website: "spam.nl" }), true, "ingevuld");
  gelijk(isBot({ website: "  " }), false, "leeg");
  gelijk(isBot({}), false, "ontbreekt");
});

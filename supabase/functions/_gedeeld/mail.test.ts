// Draaien: npx deno test supabase/functions/_gedeeld/mail.test.ts
import { htmlNaarTekst, kaalAdres, leesMailConfig, naarBericht, veiligeKopregel, zoekVerzonden } from "./mail.ts";

function gelijk(a: unknown, b: unknown, m: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
}

Deno.test("config: zonder gebruiker of wachtwoord geen mailbox", () => {
  gelijk(leesMailConfig(() => undefined), null, "leeg");
  gelijk(leesMailConfig((k) => (k === "MAIL_GEBRUIKER" ? "info@x.nl" : undefined)), null, "zonder wachtwoord");
});

Deno.test("config: standaard Mijndomein met SSL", () => {
  const c = leesMailConfig((k) => ({ MAIL_GEBRUIKER: " Info@X.nl ", MAIL_WACHTWOORD: "w" } as Record<string, string>)[k]);
  gelijk(c, { host: "mail.mijndomein.nl", gebruiker: "info@x.nl", wachtwoord: "w", imapPoort: 993, smtpPoort: 465, tls: true, naam: "Naald&Raad" }, "standaard");
});

Deno.test("kaalAdres", () => {
  gelijk(kaalAdres("Karel <Karel@Voorbeeld.nl>"), "karel@voorbeeld.nl", "met naam");
  gelijk(kaalAdres("geen adres"), null, "ongeldig");
  gelijk(kaalAdres(undefined), null, "leeg");
});

Deno.test("veiligeKopregel haalt regeleinden weg", () => {
  gelijk(veiligeKopregel("Hoi\r\nBcc: iemand@x.nl"), "Hoi Bcc: iemand@x.nl", "geen nieuwe kopregel");
  gelijk(veiligeKopregel("a".repeat(400)).length, 300, "maximaal 300");
});

Deno.test("htmlNaarTekst voert niets uit en houdt de tekst", () => {
  gelijk(htmlNaarTekst("<p>Zie <b>hier</b> &amp; daar</p><script>alert(1)</script>"), "Zie hier & daar", "script weg");
  gelijk(htmlNaarTekst("a<br>b"), "a\nb", "regeleinde");
});

Deno.test("zoekVerzonden: markering, dan bekende naam", () => {
  gelijk(zoekVerzonden([{ path: "INBOX" }, { path: "Verzonden items", specialUse: "\\Sent" }]), "Verzonden items", "markering");
  gelijk(zoekVerzonden([{ path: "INBOX" }, { path: "INBOX.Sent" }]), "INBOX.Sent", "naam");
  gelijk(zoekVerzonden([{ path: "INBOX" }]), null, "geen");
});

Deno.test("naarBericht: richting, tekst en bijlage", () => {
  const b = naarBericht(
    { messageId: "<a@b>", subject: "Vraag", date: "2026-12-08T10:00:00Z", from: { address: "Karel@X.nl" }, to: [{ address: "info@naaldenraad.nl" }], html: "<p>Hoi</p>", attachments: [{}] },
    "info@naaldenraad.nl",
    "INBOX",
    5,
  );
  gelijk(b?.richting, "in", "binnen");
  gelijk(b?.van, "karel@x.nl", "van");
  gelijk(b?.tekst, "Hoi", "uit html");
  gelijk(b?.heeft_bijlage, true, "bijlage");
  const u = naarBericht({ from: { address: "info@naaldenraad.nl" }, to: [{ address: "k@x.nl" }] }, "info@naaldenraad.nl", "Sent", 2);
  gelijk(u?.richting, "uit", "verzonden");
  gelijk(u?.message_id.startsWith("<geen-id-Sent-2-"), true, "vervanger id");
  gelijk(naarBericht({ from: { address: "x" }, to: [] }, "info@naaldenraad.nl", "INBOX", 1), null, "geen adres");
});

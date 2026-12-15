// Proefversie: vangt de losse fetch-aanroepen van de site op (boeken.ts, lesblokken, sitefotos,
// Edge Functions en de controle op gelekte wachtwoorden). Er gaat geen verzoek naar buiten.
import { ProefFout, db, proefFoto, proefLesMail, proefMailOphalen, proefMailVersturen, publiek, rpc } from "./db";

export const PROEF_URL = "https://proef.invalid";

const json = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function uidUit(init?: RequestInit): string | null {
  const kop = new Headers(init?.headers).get("Authorization") ?? "";
  const m = /^Bearer proef-(.+)$/.exec(kop);
  return m && db().gebruikers.some((g) => g.id === m[1]) ? m[1] : null;
}

export function installeer() {
  // Foto's uit de proef staan als data-url in de browser (zie fotoUrl in lib/lesblokken.ts).
  (window as unknown as { proefFoto: typeof proefFoto }).proefFoto = proefFoto;
  const echt = window.fetch.bind(window);
  window.fetch = async (invoer: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof invoer === "string" ? invoer : invoer instanceof URL ? invoer.href : invoer.url;
    // Gelekte wachtwoorden: in de proef altijd "niet gevonden".
    if (url.startsWith("https://api.pwnedpasswords.com/")) return new Response("", { status: 200 });
    if (!url.startsWith(PROEF_URL)) return echt(invoer, init);

    const pad = new URL(url).pathname;
    const rpcNaam = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(pad)?.[1];
    if (rpcNaam) {
      try {
        const args = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        const data = rpc(rpcNaam, args, uidUit(init));
        return data === null ? json(null, 204) : json(data);
      } catch (e) {
        const f = e instanceof ProefFout ? e : new ProefFout("onbekend", "Er ging iets mis.");
        return json({ code: "P0001", details: f.code, message: f.message }, 400);
      }
    }
    if (pad.startsWith("/rest/v1/")) return json(publiek(pad.slice("/rest/v1/".length)));
    if (pad === "/functions/v1/mail-ophalen" || pad === "/functions/v1/mail-versturen") {
      try {
        const b = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
        const u = uidUit(init);
        return json(
          pad.endsWith("ophalen") ? proefMailOphalen(u) : b.lesmoment ? proefLesMail(u, b.lesmoment, b.tekst) : proefMailVersturen(u, b.gesprek, b.tekst),
        );
      } catch (e) {
        const f = e instanceof ProefFout ? e : new ProefFout("onbekend", "Er ging iets mis.");
        return json({ ok: false, code: f.code, fout: f.message }, 400);
      }
    }
    if (pad.startsWith("/functions/v1/")) {
      return json({ ok: false, code: "niet_in_proef", fout: "Dit kan niet in de proefversie." }, 400);
    }
    return json({ message: "niet in de proefversie" }, 404);
  };
}

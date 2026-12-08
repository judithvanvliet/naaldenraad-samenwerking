// Edge Function "mail-ophalen": nieuwe mail uit de mailbox bij Mijndomein in het postvak van het beheer zetten.
// Alleen voor beheerders. Leest INBOX en de map met verzonden berichten via IMAP, alleen berichten na de laatst
// verwerkte, hooguit MAX_PER_MAP per map per ronde. De database bewaart alleen mail van en aan bekende adressen.
// Logs alleen met foutcodes, nooit met adressen, onderwerpen of tekst. Plan: kluis, 2026-12-06 Plan mailprogramma.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { ImapFlow } from "npm:imapflow@1";
import PostalMime from "npm:postal-mime@2";
import { antwoord, corsHeaders, toegestaneOrigin } from "../_gedeeld/http.ts";
import { alsBeheerder } from "../_gedeeld/beheerder.ts";
import { type Bericht, leesMailConfig, naarBericht, type Ontleed, zoekVerzonden } from "../_gedeeld/mail.ts";

const MAX_PER_MAP = 40;
const MELDING = "De mail ophalen lukte nu niet. Probeer het over een paar minuten opnieuw.";

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (!toegestaneOrigin(origin)) return antwoord(403, { ok: false, fout: MELDING });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (req.method !== "POST") return antwoord(405, { ok: false, fout: MELDING }, origin);

  const env = (k: string) => Deno.env.get(k);
  const url = env("SUPABASE_URL");
  const anon = env("SUPABASE_ANON_KEY");
  const service = env("SUPABASE_SERVICE_ROLE_KEY");
  const cfg = leesMailConfig(env);
  if (!url || !anon || !service) return antwoord(500, { ok: false, fout: MELDING }, origin);
  if (!(await alsBeheerder(req, url, anon))) return antwoord(403, { ok: false, fout: "Alleen voor het beheer." }, origin);
  if (!cfg) return antwoord(503, { ok: false, code: "geen_mailbox", fout: "De mailbox is nog niet gekoppeld." }, origin);

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const imap = new ImapFlow({
    host: cfg.host,
    port: cfg.imapPoort,
    secure: cfg.tls,
    doSTARTTLS: cfg.tls ? undefined : false,
    auth: { user: cfg.gebruiker, pass: cfg.wachtwoord },
    logger: false,
  });

  let opgeslagen = 0;
  let overgeslagen = 0;
  let meer = false;
  try {
    await imap.connect();
    // De map met verzonden berichten heet niet overal hetzelfde; de server markeert hem met \Sent.
    const verzonden = zoekVerzonden(await imap.list());
    const teLezen: [string, "INBOX" | "Sent"][] = [["INBOX", "INBOX"]];
    if (verzonden) teLezen.push([verzonden, "Sent"]);

    for (const [pad, soort] of teLezen) {
      const lock = await imap.getMailboxLock(pad, { readOnly: true });
      try {
        const box = imap.mailbox;
        if (!box || typeof box !== "object") continue;
        const uidvalidity = Number(box.uidValidity);
        const { data: stand, error } = await db.rpc("mail_stand", { p_map: soort });
        if (error) throw new Error("stand");
        const vanaf = stand?.uidvalidity === uidvalidity ? Number(stand.laatste_uid) : 0;

        const berichten: Bericht[] = [];
        let hoogste = vanaf;
        let n = 0;
        // "vanaf+1:*" geeft ook het laatste bericht als er niets nieuws is; daarom filteren op uid.
        for await (const m of imap.fetch(`${vanaf + 1}:*`, { uid: true, source: true }, { uid: true })) {
          if (m.uid <= vanaf) continue;
          if (n >= MAX_PER_MAP) {
            meer = true;
            break;
          }
          n++;
          hoogste = Math.max(hoogste, m.uid);
          if (!m.source || m.source.length > 5_000_000) continue; // te groot: blijft alleen in de mailbox
          try {
            const ontleed = (await PostalMime.parse(m.source, { attachmentEncoding: "arraybuffer" })) as unknown as Ontleed;
            const b = naarBericht(ontleed, cfg.gebruiker, soort, m.uid);
            if (b) berichten.push(b);
          } catch {
            // Een bericht dat niet te lezen is slaan we over; de rest van de ronde gaat door.
          }
        }
        const { data: uitkomst, error: fout } = await db.rpc("mail_verwerk", {
          p_map: soort,
          p_uidvalidity: uidvalidity,
          p_laatste_uid: hoogste,
          p_berichten: berichten,
        });
        if (fout) throw new Error("verwerk");
        opgeslagen += Number(uitkomst?.opgeslagen ?? 0);
        overgeslagen += Number(uitkomst?.overgeslagen ?? 0) + (n - berichten.length);
      } finally {
        lock.release();
      }
    }
    await imap.logout();
  } catch (e) {
    const code = e instanceof Error && ["stand", "verwerk"].includes(e.message) ? e.message : "imap";
    console.error(`mail-ophalen: ${code}`);
    try {
      await imap.logout();
    } catch {
      /* verbinding was al weg */
    }
    return antwoord(502, { ok: false, code, fout: MELDING }, origin);
  }
  return antwoord(200, { ok: true, opgeslagen, overgeslagen, meer }, origin);
});

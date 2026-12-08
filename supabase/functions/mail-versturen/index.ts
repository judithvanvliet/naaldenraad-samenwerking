// Edge Function "mail-versturen": Judith antwoordt vanuit het beheer op een gesprek, als platte tekst.
// De database controleert beheerder, tekst en verzendrem en geeft ontvanger en kopregels; de ontvanger komt dus
// nooit uit de browser. Verzenden via SMTP van de mailbox bij Mijndomein (465), daarna een kopie in de map met
// verzonden berichten, zodat webmail en telefoon hetzelfde laten zien. Geen bijlagen, geen cc of bcc.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { ImapFlow } from "npm:imapflow@1";
import nodemailer from "npm:nodemailer@6";
import MailComposer from "npm:nodemailer@6/lib/mail-composer/index.js";
import { antwoord, corsHeaders, leesJsonObject, toegestaneOrigin } from "../_gedeeld/http.ts";
import { alsBeheerder } from "../_gedeeld/beheerder.ts";
import { leesMailConfig, veiligeKopregel, zoekVerzonden } from "../_gedeeld/mail.ts";

const MAX_BODY = 30_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MELDING = "Versturen lukte nu niet. Je antwoord is niet verstuurd. Probeer het over een paar minuten opnieuw.";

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
  const beheer = await alsBeheerder(req, url, anon);
  if (!beheer) return antwoord(403, { ok: false, fout: "Alleen voor het beheer." }, origin);
  if (!cfg) return antwoord(503, { ok: false, code: "geen_mailbox", fout: "De mailbox is nog niet gekoppeld." }, origin);

  const b = await leesJsonObject(req, MAX_BODY);
  const gesprek = typeof b?.gesprek === "string" && UUID_RE.test(b.gesprek) ? b.gesprek : null;
  const tekst = typeof b?.tekst === "string" ? b.tekst.replace(/\r\n?/g, "\n").trim() : "";
  if (!gesprek || !tekst) return antwoord(400, { ok: false, fout: "Schrijf eerst een antwoord." }, origin);

  // Klaarzetten met de rechten van de beheerder: hier zitten de controle en de verzendrem.
  const klaar = await beheer.rpc("beheer_mail_klaarzetten", { p_gesprek: gesprek, p_tekst: tekst });
  if (klaar.error) {
    const f = klaar.error;
    return f.code === "P0001" && f.message
      ? antwoord(400, { ok: false, code: f.details, fout: f.message }, origin)
      : antwoord(500, { ok: false, fout: MELDING }, origin);
  }
  const k = klaar.data as { aan: string; onderwerp: string; in_reply_to: string | null; references: string | null };
  const domein = cfg.gebruiker.split("@")[1];
  const messageId = `<${crypto.randomUUID()}@${domein}>`;
  const datum = new Date();
  const mail = {
    from: { name: cfg.naam, address: cfg.gebruiker },
    to: k.aan,
    subject: veiligeKopregel(k.onderwerp),
    text: tekst,
    messageId,
    date: datum,
    ...(k.in_reply_to ? { inReplyTo: k.in_reply_to } : {}),
    ...(k.references ? { references: k.references } : {}),
  };

  try {
    const smtp = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.smtpPoort,
      secure: cfg.tls,
      ignoreTLS: !cfg.tls,
      auth: { user: cfg.gebruiker, pass: cfg.wachtwoord },
    });
    await smtp.sendMail(mail);
  } catch {
    console.error("mail-versturen: smtp");
    return antwoord(502, { ok: false, code: "smtp", fout: MELDING }, origin);
  }

  // Vanaf hier is de mail verstuurd. Lukt de kopie of het vastleggen niet, dan melden we dat, maar niet als fout.
  let kopie = true;
  try {
    const ruw: Uint8Array = await new MailComposer(mail).compile().build();
    const imap = new ImapFlow({
      host: cfg.host,
      port: cfg.imapPoort,
      secure: cfg.tls,
      doSTARTTLS: cfg.tls ? undefined : false,
      auth: { user: cfg.gebruiker, pass: cfg.wachtwoord },
      logger: false,
    });
    await imap.connect();
    let verzonden = zoekVerzonden(await imap.list());
    if (!verzonden) {
      // Geen map met verzonden berichten: maak er een, zodat webmail en telefoon het antwoord ook tonen.
      await imap.mailboxCreate("Sent");
      verzonden = "Sent";
    }
    await imap.append(verzonden, ruw, ["\\Seen"], datum);
    await imap.logout();
  } catch {
    kopie = false;
    console.error("mail-versturen: kopie");
  }

  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const vast = await db.rpc("mail_verwerk", {
    p_map: null,
    p_uidvalidity: null,
    p_laatste_uid: null,
    p_berichten: [{
      message_id: messageId,
      in_reply_to: k.in_reply_to,
      references: (k.references ?? "").split(" ").filter(Boolean),
      richting: "uit",
      van: cfg.gebruiker,
      aan: k.aan,
      onderwerp: mail.subject,
      datum: datum.toISOString(),
      tekst,
      heeft_bijlage: false,
    }],
  });
  if (vast.error) console.error("mail-versturen: vastleggen");
  return antwoord(200, { ok: true, kopie, vastgelegd: !vast.error }, origin);
});

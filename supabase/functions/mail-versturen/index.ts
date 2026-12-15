// Edge Function "mail-versturen": Judith antwoordt vanuit het beheer op een gesprek, of mailt de deelnemers van een les
// (bijvoorbeeld na het verplaatsen). Altijd platte tekst.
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
  const uuid = (v: unknown) => (typeof v === "string" && UUID_RE.test(v) ? v : null);
  const gesprek = uuid(b?.gesprek);
  const les = uuid(b?.lesmoment);
  const tekst = typeof b?.tekst === "string" ? b.tekst.replace(/\r\n?/g, "\n").trim() : "";
  // Precies één doel: een antwoord in een gesprek, of een bericht aan de deelnemers van een les.
  if (!tekst || !gesprek === !les) return antwoord(400, { ok: false, fout: "Schrijf eerst een bericht." }, origin);

  // Klaarzetten met de rechten van de beheerder: hier zitten de controle en de verzendrem.
  const klaar = gesprek
    ? await beheer.rpc("beheer_mail_klaarzetten", { p_gesprek: gesprek, p_tekst: tekst })
    : await beheer.rpc("beheer_les_mail_klaarzetten", { p_lesmoment: les, p_tekst: tekst });
  if (klaar.error) {
    const f = klaar.error;
    return f.code === "P0001" && f.message
      ? antwoord(400, { ok: false, code: f.details, fout: f.message }, origin)
      : antwoord(500, { ok: false, fout: MELDING }, origin);
  }
  const k = klaar.data as { aan: string | string[]; onderwerp: string; in_reply_to?: string | null; references?: string | null };
  const domein = cfg.gebruiker.split("@")[1];
  // Elke deelnemer krijgt een eigen mail, zodat niemand de adressen van de anderen ziet.
  const mails = [k.aan].flat().map((aan) => ({
    from: { name: cfg.naam, address: cfg.gebruiker },
    to: aan,
    subject: veiligeKopregel(k.onderwerp),
    text: tekst,
    messageId: `<${crypto.randomUUID()}@${domein}>`,
    date: new Date(),
    ...(k.in_reply_to ? { inReplyTo: k.in_reply_to } : {}),
    ...(k.references ? { references: k.references } : {}),
  }));

  const verstuurd: typeof mails = [];
  const smtp = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.smtpPoort,
    secure: cfg.tls,
    ignoreTLS: !cfg.tls,
    auth: { user: cfg.gebruiker, pass: cfg.wachtwoord },
  });
  for (const mail of mails) {
    try {
      await smtp.sendMail(mail);
      verstuurd.push(mail);
    } catch {
      console.error("mail-versturen: smtp");
    }
  }
  if (verstuurd.length === 0) return antwoord(502, { ok: false, code: "smtp", fout: MELDING }, origin);

  // Vanaf hier is er mail verstuurd. Lukt de kopie of het vastleggen niet, dan melden we dat, maar niet als fout.
  let kopie = true;
  try {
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
    for (const mail of verstuurd) {
      const ruw: Uint8Array = await new MailComposer(mail).compile().build();
      await imap.append(verzonden, ruw, ["\\Seen"], mail.date);
    }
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
    p_berichten: verstuurd.map((mail) => ({
      message_id: mail.messageId,
      in_reply_to: k.in_reply_to ?? null,
      references: (k.references ?? "").split(" ").filter(Boolean),
      richting: "uit",
      van: cfg.gebruiker,
      aan: mail.to,
      onderwerp: mail.subject,
      datum: mail.date.toISOString(),
      tekst,
      heeft_bijlage: false,
    })),
  });
  if (vast.error) console.error("mail-versturen: vastleggen");
  return antwoord(200, { ok: true, kopie, vastgelegd: !vast.error, verstuurd: verstuurd.length, mislukt: mails.length - verstuurd.length }, origin);
});

// Nagebootste Mollie voor lokale tests van betaling-starten en mollie-webhook. Nooit op productie.
// Starten: npx deno run --allow-net supabase/proef/nep-mollie.ts   (luistert op poort 8099)
// De Edge Functions bereiken hem via MOLLIE_API_URL=http://host.docker.internal:8099/v2.
// Bedienen tijdens een test:
//   POST /nep/status   {"id": "tr_...", "status": "paid"}         status van een betaling zetten
//   POST /nep/bedrag   {"id": "tr_...", "value": "1.00"}          ander bedrag teruggeven (fout nabootsen)
//   POST /nep/chargeback {"id": "tr_..."}                         chargeback van het hele bedrag
//   POST /nep/weiger   {"aan": true}                              aanmaken van betalingen laten mislukken
//   GET  /nep/laatste                                             de laatst aangemaakte betaling (met body)
//   GET  /nep/mails                                               mails die via de nagebootste Brevo zijn verstuurd
// Brevo nabootsen voor de bevestigingsmail: BREVO_API_URL=http://host.docker.internal:8099/brevo/v3/smtp/email.

type Nep = { id: string; status: string; amount: { currency: string; value: string }; amountChargedBack?: unknown; body: unknown };
const betalingen = new Map<string, Nep>();
let weiger = false;
let laatste: Nep | null = null;
const mails: unknown[] = [];

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve({ port: 8099, hostname: "0.0.0.0" }, async (req) => {
  const pad = new URL(req.url).pathname;

  if (req.method === "POST" && pad === "/brevo/v3/smtp/email") {
    mails.push(await req.json());
    return json(201, { messageId: `<nep-${mails.length}@brevo.test>` });
  }
  if (pad === "/nep/mails") return json(200, mails);

  if (pad.startsWith("/nep/")) {
    const b = req.method === "POST" ? await req.json() : {};
    const p = b.id ? betalingen.get(b.id) : undefined;
    if (pad === "/nep/weiger") { weiger = b.aan === true; return json(200, { weiger }); }
    if (pad === "/nep/laatste") return json(200, laatste);
    if (!p) return json(404, { fout: "onbekend" });
    if (pad === "/nep/status") p.status = b.status;
    if (pad === "/nep/bedrag") p.amount = { currency: "EUR", value: b.value };
    if (pad === "/nep/chargeback") p.amountChargedBack = p.amount;
    return json(200, p);
  }

  if (!/^Bearer test_[A-Za-z0-9]{20,}$/.test(req.headers.get("Authorization") ?? "")) return json(401, { title: "Unauthorized" });

  if (req.method === "POST" && pad === "/v2/payments") {
    if (weiger) return json(503, { title: "Service Unavailable" });
    const body = await req.json();
    const id = `tr_Nep${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
    const p: Nep = { id, status: "open", amount: body.amount, body };
    betalingen.set(id, p);
    laatste = p;
    return json(201, { resource: "payment", id, status: "open", amount: body.amount,
      _links: { checkout: { href: `https://nep-mollie.test/checkout/${id}` } } });
  }

  const m = pad.match(/^\/v2\/payments\/(tr_[A-Za-z0-9]+)$/);
  if (req.method === "GET" && m) {
    const p = betalingen.get(m[1]);
    if (!p) return json(404, { title: "Not Found" });
    return json(200, { resource: "payment", id: p.id, status: p.status, amount: p.amount,
      ...(p.amountChargedBack ? { amountChargedBack: p.amountChargedBack } : {}) });
  }
  return json(404, { title: "Not Found" });
});

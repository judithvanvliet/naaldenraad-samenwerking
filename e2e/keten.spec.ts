import { expect, test, type Page } from "@playwright/test";
import { maakAccount, sql, stack, testWachtwoord, uniek } from "./stack";

// De hele keten met een account: inloggen, een les boeken, betalen via Mollie en de les en de factuur terugzien in
// Mijn account. Alleen tegen de lokale stack, met de nagebootste Mollie:
//   npx deno run --allow-net supabase/proef/nep-mollie.ts
//   npx supabase functions serve --env-file <bestand met testwaarden, zie README>
// Draaien de functies of de nagebootste Mollie niet, dan slaat de test zichzelf over.
test.describe.configure({ mode: "serial" });

const NEP = "http://127.0.0.1:8099";
const run = uniek();
// Eigen voorvoegsel: de opruimstap van accounts.spec.ts (e2e-) kan klanten met betalingen niet verwijderen.
const klant = { email: `e2f-${run}@example.com`, wachtwoord: testWachtwoord() };
let proefmodusVooraf = "f";

const ruimOp = () =>
  sql(`
    alter table public.facturen disable trigger factuur_vast;
    delete from public.facturen where klant_id in (select id from public.klanten where email like 'e2f-%@example.com');
    alter table public.facturen enable trigger factuur_vast;
    delete from privaat.factuurteller t where not exists (select 1 from public.facturen f where f.jaar = t.jaar);
    delete from privaat.account_koppelingen where klant_id in (select id from public.klanten where email like 'e2f-%@example.com');
    delete from public.betalingen where klant_id in (select id from public.klanten where email like 'e2f-%@example.com');
    delete from public.kaartmutaties where kaart_id in (select s.id from public.strippenkaarten s join public.klanten k on k.id = s.klant_id where k.email like 'e2f-%@example.com');
    delete from public.boekingen where klant_id in (select id from public.klanten where email like 'e2f-%@example.com');
    delete from public.strippenkaarten where klant_id in (select id from public.klanten where email like 'e2f-%@example.com');
    delete from public.klanten where email like 'e2f-%@example.com';
    delete from auth.users where email like 'e2f-%@example.com';`);

test.beforeAll(async () => {
  const nep = await fetch(`${NEP}/nep/mails`).catch(() => null);
  const functie = await fetch(`${stack.API_URL}/functions/v1/mollie-webhook`, { method: "GET" }).catch(() => null);
  test.skip(!nep?.ok || functie?.status !== 405, "De nagebootste Mollie of de lokale Edge Functions draaien niet.");
  ruimOp();
  proefmodusVooraf = sql("select proefmodus from public.boek_instellingen");
  // De echte route: via de Edge Function en Mollie, niet het nagebootste betaalscherm van de proefmodus.
  sql("update public.boek_instellingen set proefmodus = false");
  await maakAccount(klant.email, klant.wachtwoord, { voornaam: "Fenna", achternaam: "Keten", telefoon: "0612345678" });
});

test.afterAll(() => {
  sql(`update public.boek_instellingen set proefmodus = ${proefmodusVooraf === "t" ? "true" : "false"}`);
  ruimOp();
});

async function wachtOpCaptcha(page: Page) {
  const veld = page.locator('input[name="cf-turnstile-response"]');
  await page.waitForTimeout(200);
  if (await veld.count()) await expect(veld.first()).toHaveValue(/.+/, { timeout: 15_000 });
}

async function logIn(page: Page, na: string) {
  await page.goto(`/inloggen?na=${encodeURIComponent(na)}`);
  await page.getByLabel("E-mailadres").fill(klant.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(klant.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await page.waitForURL(`**${na}`);
}

test("de agenda staat in het menu van de site", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Agenda en boeken" }).click();
  await expect(page.getByRole("heading", { name: "Lessen boeken" })).toBeVisible();
});

test("account zonder boeking ziet een leeg overzicht", async ({ page }) => {
  await logIn(page, "/account");
  await expect(page.getByRole("heading", { name: "Mijn lessen en strippenkaarten" })).toBeVisible();
  await expect(page.getByText("Je hebt nog geen les of strippenkaart gekocht.")).toBeVisible();
  await expect(page.getByText("Je hebt nog niets betaald.")).toBeVisible();
});

test("zonder account start er geen betaling, ook niet buiten het scherm om", async ({ page }) => {
  const les = sql("select m.id from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id where s.prijs_cent > 0 and m.cursus_id is null and m.status = 'gepland' and m.begint_op > now() limit 1");
  const start = (kop: Record<string, string>) =>
    fetch(`${stack.API_URL}/functions/v1/betaling-starten`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:8092", apikey: stack.ANON_KEY, ...kop },
      body: JSON.stringify({ soort: "losse_les", id: les, voornaam: "Gast", email: klant.email, token: "XXXX.DUMMY.TOKEN.XXXX", website: "" }),
    });
  for (const kop of [{}, { Authorization: `Bearer ${stack.ANON_KEY}` }, { Authorization: "Bearer verzonnen.verzonnen.verzonnen" }] as Record<string, string>[]) {
    const res = await start(kop);
    expect(res.status).toBe(401);
    expect(((await res.json()) as { code: string }).code).toBe("niet_ingelogd");
  }
  expect(sql(`select count(*) from public.klanten where email = '${klant.email}'`)).toBe("0");

  await page.goto("/boeken?deel=kaart");
  await page.getByRole("button", { name: "Kopen", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Log in om te boeken" })).toBeVisible();
});

test("ingelogd een les boeken, betalen via Mollie en terugzien in het account met factuur", async ({ page }) => {
  await logIn(page, "/boeken");
  // De kalender begint bij de eerste les; blader naar een les die je los kunt boeken.
  const kalender = page.getByTestId("agenda-kalender");
  const les = kalender.locator("[data-les]").filter({ hasText: "Werken aan je eigen project" });
  await expect(kalender).toBeVisible();
  for (let i = 0; i < 6 && (await les.count()) === 0; i++) await kalender.getByRole("button", { name: "Volgende maand" }).click();
  await les.first().click();
  await page.getByRole("button", { name: "Losse les" }).first().click();
  // Naam en adres komen uit het account; het adres is niet te wijzigen.
  await expect(page.getByLabel("Voornaam")).toHaveValue("Fenna");
  const mail = page.getByLabel("E-mailadres");
  await expect(mail).toHaveValue(klant.email);
  await expect(mail).toHaveAttribute("readonly", "");
  await wachtOpCaptcha(page);

  // De betaalpagina van de nagebootste Mollie bestaat niet echt: onderscheppen en zelf de uitkomst zetten.
  await page.route("https://nep-mollie.test/**", (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Nep-Mollie</h1>" }));
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.waitForURL("https://nep-mollie.test/checkout/**");
  const mollieId = page.url().split("/").pop()!;
  expect(mollieId).toMatch(/^tr_Nep/);
  const betalingId = sql(`select id from public.betalingen where mollie_id = '${mollieId}'`);
  expect(betalingId).toMatch(/^[0-9a-f-]{36}$/);
  expect(sql(`select count(*) from public.facturen where betaling_id = '${betalingId}'`)).toBe("0");

  // Terug op de site vóór Mollie iets gemeld heeft: de site wacht en boekt nog niets.
  await page.goto(`/boeken/betalen/${betalingId}`);
  await expect(page.getByText("We wachten op de bevestiging van je betaling.")).toBeVisible();

  // Mollie meldt de betaling: status op betaald en de webhook aanroepen, zoals Mollie dat doet.
  await fetch(`${NEP}/nep/status`, { method: "POST", body: JSON.stringify({ id: mollieId, status: "paid" }) });
  const hook = await fetch(`${stack.API_URL}/functions/v1/mollie-webhook`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `id=${mollieId}`,
  });
  expect(hook.status).toBe(200);
  await expect(page.getByRole("heading", { name: "Je les is geboekt" })).toBeVisible({ timeout: 15_000 });

  // De bevestigingsmail is verstuurd (nagebootste Brevo).
  const mails = (await (await fetch(`${NEP}/nep/mails`)).json()) as { to?: { email: string }[] }[];
  expect(mails.some((m) => m.to?.some((t) => t.email === klant.email))).toBe(true);

  // Alleen hetzelfde adres is niet genoeg: zonder de link uit de mail toont het account nog niets.
  await page.goto("/account");
  await expect(page.getByText("Op je e-mailadres staan al lessen of een strippenkaart.")).toBeVisible();
  // De link uit de bevestigingsmail openen terwijl je bent ingelogd koppelt het account.
  const tekst = JSON.stringify(mails.filter((m) => m.to?.some((t) => t.email === klant.email)).pop());
  const code = /\/mijn\/([0-9a-f-]{36})/.exec(tekst)?.[1];
  expect(code).toBeTruthy();
  await page.goto(`/mijn/${code}`);
  await expect(page.getByRole("heading", { name: "Je komende lessen" })).toBeVisible();

  // In het account: de les en de factuur.
  await page.goto("/account");
  const lessen = page.getByRole("region", { name: "Mijn lessen en strippenkaarten" });
  await expect(lessen.getByRole("list", { name: "Komende lessen" }).getByRole("listitem")).toHaveCount(1);
  const facturen = page.getByRole("region", { name: "Betalingen en facturen" });
  await expect(facturen.getByRole("listitem")).toHaveCount(1);
  await expect(facturen.getByRole("listitem")).toContainText("betaald");
  const nummer = sql(`select nummer from public.facturen where betaling_id = '${betalingId}'`);
  await expect(facturen.getByRole("listitem")).toContainText(nummer);

  await facturen.getByRole("link", { name: "Bekijken en afdrukken" }).click();
  await page.waitForURL(`**/account/factuur/${nummer}`);
  await expect(page.getByText(`Nummer ${nummer}`)).toBeVisible();
  await expect(page.getByText("via een online betaling")).toBeVisible();
  await expect(page.getByRole("button", { name: "Afdrukken of opslaan als pdf" })).toBeVisible();

  // Vanuit het account naar Mijn lessen: daar kan verzetten en afzeggen.
  await page.goto("/account");
  await page.getByRole("link", { name: "Lessen bekijken, verzetten of afzeggen" }).click();
  await expect(page.getByRole("heading", { name: "Je komende lessen" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Afzeggen" })).toBeVisible();
});

test("een ander account ziet deze factuur niet", async ({ page }) => {
  const ander = { email: `e2f-ander-${run}@example.com`, wachtwoord: testWachtwoord() };
  await maakAccount(ander.email, ander.wachtwoord, { voornaam: "Guus", achternaam: "Ander", telefoon: "0687654321" });
  const nummer = sql(`select f.nummer from public.facturen f join public.klanten k on k.id = f.klant_id where k.email = '${klant.email}'`);
  await page.goto(`/inloggen?na=${encodeURIComponent(`/account/factuur/${nummer}`)}`);
  await page.getByLabel("E-mailadres").fill(ander.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(ander.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await expect(page.getByText("Deze factuur staat niet bij je account.")).toBeVisible();
});

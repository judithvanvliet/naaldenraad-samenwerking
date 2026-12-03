import { expect, test, type Page } from "@playwright/test";
import { PRIVACY_VERSIE } from "../src/lib/privacy";
import { inlogApi, linkUitMail, maakAccount, rest, sql, stack, testWachtwoord, tokenVoor, uniek } from "./stack";

// Accounts (oorspronkelijk mijlpaal A): registreren, kinderen, inloggen en afscherming. Alleen tegen de lokale stack.
// Boeken en betalen lopen via het boekenmodel (besluit John 3-12) en worden getest in supabase/tests/boeken_regels.sql.
test.describe.configure({ mode: "serial" });

const run = uniek();
const ouderA = { email: `e2e-a-${run}@example.com`, wachtwoord: testWachtwoord() };
const ouderB = { email: `e2e-b-${run}@example.com`, wachtwoord: testWachtwoord() };
const beheerder = { email: `e2e-beheer-${run}@example.com`, wachtwoord: testWachtwoord() };

test.beforeAll(async () => {
  // Vorige e2e-runs opruimen.
  sql(`
    delete from public.boekingen where klant_id in (select id from public.klanten where email like 'e2e-%@example.com');
    delete from public.klanten where email like 'e2e-%@example.com';
    delete from auth.users where email like 'e2e-%@example.com';
    delete from public.beheerders where email like 'e2e-%@example.com';`);
  await maakAccount(ouderB.email, ouderB.wachtwoord, { voornaam: "Bram", achternaam: "Ander", telefoon: "0687654321" });
  await maakAccount(beheerder.email, beheerder.wachtwoord);
  sql(`insert into public.beheerders (email) values ('${beheerder.email}');`);
});

/** Wacht tot Turnstile een token heeft gegeven (alleen als de widget op de pagina staat). */
async function wachtOpCaptcha(page: Page) {
  const veld = page.locator('input[name="cf-turnstile-response"]');
  await page.waitForTimeout(200);
  if (await veld.count()) await expect(veld.first()).toHaveValue(/.+/, { timeout: 15_000 });
}

async function logIn(page: Page, wie: { email: string; wachtwoord: string }, na: string) {
  await page.goto(`/inloggen?na=${encodeURIComponent(na)}`);
  await page.getByLabel("E-mailadres").fill(wie.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(wie.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await page.waitForURL(`**${na}`);
}

test("ouder registreert via Inloggen en voegt twee kinderen toe", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Hoofdmenu" }).getByRole("link", { name: "Inloggen" }).click();
  await page.waitForURL("**/inloggen**");
  await page.getByRole("link", { name: "Nog geen account? Maak er een aan" }).click();
  await page.getByLabel("Voornaam").fill("Anna");
  await page.getByLabel("Achternaam").fill("Proef");
  await page.getByLabel("E-mailadres").fill(ouderA.email);
  await page.getByLabel("Telefoonnummer").fill("06 1234 5678");
  await page.getByLabel("Wachtwoord", { exact: true }).fill(ouderA.wachtwoord);
  await page.getByLabel("Herhaal wachtwoord").fill(ouderA.wachtwoord);
  await page.getByLabel(/privacyverklaring/).check();
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Account aanmaken" }).click();
  await expect(page.getByRole("heading", { name: "Kijk in je mailbox" })).toBeVisible();
  // Het vinkje wordt vastgelegd met de versie die op /privacy staat.
  expect(sql(`select p.privacy_versie from public.profielen p join auth.users u on u.id = p.id where u.email = '${ouderA.email}'`))
    .toBe(PRIVACY_VERSIE);

  await page.goto(await linkUitMail(ouderA.email, "verify"));
  await page.waitForURL((u) => u.pathname === "/account", { timeout: 20_000 });
  await expect(page.getByText("Hallo Anna.")).toBeVisible();
  for (const naam of ["Lotte", "Sem"]) {
    await page.getByLabel("Voornaam van je kind").fill(naam);
    await page.getByRole("button", { name: "Kind toevoegen" }).click();
    await expect(page.getByText(`${naam} is toegevoegd.`)).toBeVisible();
  }
  await expect(page.getByRole("link", { name: "Naar de agenda" })).toHaveAttribute("href", "/boeken");
  expect(Number(sql(`select count(*) from public.kinderen k join auth.users u on u.id = k.ouder_id where u.email = '${ouderA.email}'`))).toBe(2);
});

test("tweede ouder logt in en voegt een kind toe", async ({ page }) => {
  await logIn(page, ouderB, "/account");
  await page.getByLabel("Voornaam van je kind").fill("Bo");
  await page.getByRole("button", { name: "Kind toevoegen" }).click();
  await expect(page.getByText("Bo is toegevoegd.")).toBeVisible();
});

test("ouder meldt twee kinderen aan voor de gratis workshop en meldt er een af", async ({ page }) => {
  // Uitgelogd: de agenda stuurt naar inloggen en weer terug.
  await page.goto("/boeken");
  const workshop = page.getByRole("listitem").filter({ hasText: "Proefworkshop kinderen" }).filter({ hasText: "10:00 – 11:00" }).last(); // de les zelf, niet de dag eromheen
  await expect(workshop).toContainText("Gratis");
  await workshop.getByRole("button", { name: "Kinderen aanmelden" }).click();
  await expect(page.getByRole("link", { name: "Inloggen" }).last()).toHaveAttribute("href", "/inloggen?na=%2Fboeken");

  await logIn(page, ouderA, "/boeken");
  await workshop.getByRole("button", { name: "Kinderen aanmelden" }).click();
  await page.getByRole("checkbox", { name: "Lotte" }).check();
  await page.getByRole("checkbox", { name: "Sem" }).check();
  await page.getByRole("button", { name: "Aanmelden" }).click();
  await expect(page.getByText("Lotte en Sem staan erbij voor Proefworkshop kinderen")).toBeVisible();
  await expect(workshop).toContainText("Nog 4 plekken");
  expect(sql(`
    select string_agg(k.voornaam, ',' order by k.voornaam) from public.boekingen b
    join public.kinderen k on k.id = b.kind_id join auth.users u on u.id = k.ouder_id
    where u.email = '${ouderA.email}' and b.status = 'geboekt' and b.betaalwijze = 'gratis'`)).toBe("Lotte,Sem");

  // Een derde keer aanmelden kan niet: het maximum van twee is bereikt.
  await workshop.getByRole("button", { name: "Kinderen aanmelden" }).click();
  await expect(page.getByText("staat er al bij")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Aanmelden", exact: true })).toHaveCount(0);

  await page.goto("/account");
  const lotte = page.getByRole("listitem").filter({ hasText: "Lotte" }).filter({ hasText: "Proefworkshop kinderen" });
  page.once("dialog", (d) => d.accept());
  await lotte.getByRole("button", { name: "Afmelden" }).click();
  await expect(page.getByText("Lotte is afgemeld.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Proefworkshop kinderen" })).toHaveCount(1);
  expect(sql(`
    select b.status from public.boekingen b join public.kinderen k on k.id = b.kind_id
    join auth.users u on u.id = k.ouder_id where u.email = '${ouderA.email}' and k.voornaam = 'Lotte'`)).toBe("afgezegd");
});

test("Judith logt in op het beheer en ziet het rooster", async ({ page }) => {
  await page.goto("/beheer");
  await page.getByLabel("E-mailadres").fill(beheerder.email);
  await page.getByLabel("Wachtwoord").fill(beheerder.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Rooster en deelnemers" })).toBeVisible();
  // Bij de gratis workshop ziet Judith het kind, de ouder en het telefoonnummer.
  const workshop = page.getByRole("button", { name: /Proefworkshop kinderen/ }).first();
  await workshop.click();
  await expect(page.getByText("kind van Anna Proef · 06 1234 5678").first()).toBeVisible();
});

test("de terugverwijzing na inloggen blijft op de eigen site", async ({ page }) => {
  for (const na of ["/\\example.org", "/\t/example.org", "//example.org", "https://example.org"]) {
    await page.context().clearCookies();
    await page.goto("/");
    await page.evaluate(() => window.localStorage.clear());
    await page.goto(`/inloggen?na=${encodeURIComponent(na)}`);
    await page.getByLabel("E-mailadres").fill(ouderB.email);
    await page.getByLabel("Wachtwoord", { exact: true }).fill(ouderB.wachtwoord);
    await wachtOpCaptcha(page);
    await page.getByRole("button", { name: "Inloggen" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/inloggen"), { timeout: 10_000 }).catch(() => {});
    expect(new URL(page.url()).hostname, `na=${JSON.stringify(na)}`).not.toContain("example.org");
    expect(new URL(page.url()).pathname, `na=${JSON.stringify(na)}`).toBe("/account");
  }
});

test("inloggen zonder spamcontrole wordt door de server geweigerd", async () => {
  const zonder = await inlogApi(ouderB.email, ouderB.wachtwoord, null);
  expect(zonder.status).toBe(400);
  expect(await zonder.text()).toMatch(/captcha/i);
  expect((await inlogApi(ouderB.email, ouderB.wachtwoord)).status).toBe(200);
});

test("andere ouders en anonieme bezoekers zien geen gegevens van anderen", async () => {
  for (const tabel of ["profielen", "kinderen", "boekingen", "klanten", "betalingen"]) {
    const anon = await rest(`${tabel}?select=*`);
    expect([200, 401, 403]).toContain(anon.status);
    if (anon.status === 200) expect(await anon.json()).toEqual([]);
  }
  const tokenB = await tokenVoor(ouderB.email, ouderB.wachtwoord);
  const kinderen = (await (await rest("kinderen?select=voornaam", tokenB)).json()) as { voornaam: string }[];
  expect(kinderen.map((k) => k.voornaam)).toEqual(["Bo"]);
  const profielen = (await (await rest("profielen?select=voornaam", tokenB)).json()) as { voornaam: string }[];
  expect(profielen.map((p) => p.voornaam)).toEqual(["Bram"]);
  const rooster = await rest("rpc/beheer_rooster", tokenB, { method: "POST", body: "{}" });
  expect(rooster.ok).toBe(false);
  // Het openbare aanbod toont alleen aantallen, geen namen.
  const aanbod = await (await rest("rpc/boek_aanbod", undefined, { method: "POST", body: "{}" })).text();
  expect(aanbod).not.toMatch(/Lotte|Anna|example\.com/);
  expect(stack.API_URL).toContain("127.0.0.1");
});

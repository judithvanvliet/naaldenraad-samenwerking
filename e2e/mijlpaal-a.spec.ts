import { expect, test, type Page } from "@playwright/test";
import { PRIVACY_VERSIE } from "../src/lib/privacy";
import { inlogApi, linkUitMail, maakAccount, rest, sql, stack, testWachtwoord, tokenVoor, uniek } from "./stack";

// Mijlpaal A, de criteria uit de opdracht als scenario's. Alleen tegen de lokale stack met proefdata.
test.describe.configure({ mode: "serial" });

const run = uniek();
const ouderA = { email: `e2e-a-${run}@example.com`, wachtwoord: testWachtwoord() };
const ouderB = { email: `e2e-b-${run}@example.com`, wachtwoord: testWachtwoord() };
const beheerder = { email: `e2e-beheer-${run}@example.com`, wachtwoord: testWachtwoord() };
let moment = "";

test.beforeAll(async () => {
  // Proefles klaarzetten en vorige e2e-runs opruimen.
  sql(`
    insert into public.lessoorten (naam, doelgroep, duur_minuten, max_deelnemers, lesblok_id, toelichting)
    select 'Kids-proefworkshop', 'kinderen', 90, 6, id, 'Gratis proefworkshop in de kerstvakantie'
    from public.lesblokken where titel = 'Kids Studio' on conflict (naam) do nothing;
    insert into public.lesmomenten (lessoort_id, begint_op, capaciteit, status)
    select id, timestamptz '2026-12-23 14:00 Europe/Amsterdam', 6, 'open' from public.lessoorten where naam = 'Kids-proefworkshop'
    on conflict (lessoort_id, begint_op) do nothing;
    delete from auth.users where email like 'e2e-%@example.com';
    delete from public.beheerders where email like 'e2e-%@example.com';`);
  moment = sql(`select m.id from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
    where s.naam = 'Kids-proefworkshop' and m.begint_op = timestamptz '2026-12-23 14:00 Europe/Amsterdam'`);
  sql(`delete from public.boekingen where lesmoment_id = '${moment}'; update public.lesmomenten set status = 'open', capaciteit = 6 where id = '${moment}';`);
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

const vrij = () => Number(sql(`select capaciteit - privaat.bezet(id) from public.lesmomenten where id = '${moment}'`));

async function logIn(page: Page, wie: { email: string; wachtwoord: string }, na: string) {
  await page.goto(`/inloggen?na=${encodeURIComponent(na)}`);
  await page.getByLabel("E-mailadres").fill(wie.email);
  await page.getByLabel("Wachtwoord", { exact: true }).fill(wie.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await page.waitForURL(`**${na}`);
}

test("ouder registreert via de route home → lestype → data en boekt twee kinderen", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /Data en aanmelden voor Kids Studio/ }).click();
  await expect(page.getByRole("heading", { name: "Data", exact: true })).toBeVisible();
  const rij = page.getByRole("listitem").filter({ hasText: "Kids-proefworkshop" });
  await expect(rij).toContainText("woensdag 23 december, 14.00 – 15.30 uur");
  await rij.getByRole("link", { name: "Aanmelden" }).click();

  await page.getByRole("link", { name: "Account aanmaken" }).click();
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
  await page.waitForURL(`**/boeken/${moment}`);

  await page.getByLabel("Voornaam van je kind").fill("Lotte");
  await page.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByLabel("Lotte", { exact: true })).toBeChecked();
  await page.getByLabel("Nog een kind toevoegen").fill("Sem");
  await page.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByLabel("Sem", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "2 plekken vasthouden" }).click();
  await expect(page.getByText(/We houden 2 plekken voor je vast \(Lotte en Sem\)/)).toBeVisible();

  // Vasthouden duurt 15 minuten, gemeten in de database.
  const minuten = Number(sql(`select round(extract(epoch from max(vastgehouden_tot) - now()) / 60) from public.boekingen where lesmoment_id = '${moment}'`));
  expect(minuten).toBe(15);

  await page.getByRole("button", { name: "Aanmelding bevestigen" }).click();
  await expect(page.getByRole("heading", { name: "Je aanmelding staat" })).toBeVisible();
  await expect(page.getByText("Aangemeld: Lotte en Sem.")).toBeVisible();
  expect(vrij()).toBe(4);
});

test("een vastgehouden plek komt na 15 minuten vrij", async ({ page }) => {
  await logIn(page, ouderB, `/boeken/${moment}`);
  await page.getByLabel("Voornaam van je kind").fill("Bo");
  await page.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByLabel("Bo", { exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Plek vasthouden" }).click();
  await expect(page.getByText(/We houden de plek voor je vast/)).toBeVisible();
  expect(vrij()).toBe(3);

  // De klok 16 minuten vooruit zetten voor deze boeking (in plaats van een kwartier te wachten).
  sql(`update public.boekingen set vastgehouden_tot = now() - interval '1 minute' where lesmoment_id = '${moment}' and status = 'vastgehouden'`);
  expect(vrij()).toBe(4);
  await page.getByRole("button", { name: "Aanmelding bevestigen" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(Number(sql(`select count(*) from public.boekingen where lesmoment_id = '${moment}' and status = 'bevestigd'`))).toBe(2);
});

test("aanmelding boven de capaciteit van 6 wordt geweigerd", async ({ page }) => {
  // Drie plekken bezetten door een derde gezin, zodat er 1 vrij is.
  const vulId = await maakAccount(`e2e-vul-${run}@example.com`, testWachtwoord(), { voornaam: "Vera", achternaam: "Vol", telefoon: "0611111111" });
  sql(`with k as (insert into public.kinderen (ouder_id, voornaam) select '${vulId}', n from unnest(array['X','Y','Z']) n returning id)
       insert into public.boekingen (lesmoment_id, ouder_id, kind_id, status) select '${moment}', '${vulId}', id, 'bevestigd' from k;`);
  expect(vrij()).toBe(1);

  await logIn(page, ouderB, `/boeken/${moment}`);
  await expect(page.getByText("Nog 1 plek vrij.")).toBeVisible();
  await page.getByLabel("Nog een kind toevoegen").fill("Mees");
  await page.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByLabel("Mees", { exact: true })).toBeChecked();
  await page.getByLabel("Bo").check();
  await page.getByRole("button", { name: "2 plekken vasthouden" }).click();
  await expect(page.getByRole("alert")).toContainText("Er zijn niet genoeg plekken meer vrij voor iedereen die je wilt aanmelden.");
  await expect(page.getByRole("button", { name: "Aanmelding bevestigen" })).toHaveCount(0);
  expect(vrij()).toBe(1);
  expect(Number(sql(`select count(*) from public.boekingen where lesmoment_id = '${moment}' and status = 'vastgehouden' and vastgehouden_tot > now()`))).toBe(0);
});

test("Judith ziet de deelnemerslijst en de afdruk toont alleen voor- en achternaam", async ({ page }) => {
  await page.goto("/beheer");
  await page.getByLabel("E-mailadres").fill(beheerder.email);
  await page.getByLabel("Wachtwoord").fill(beheerder.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  const les = page.getByRole("listitem").filter({ hasText: "Kids-proefworkshop" }).filter({ hasText: "23 december" });
  const tabel = les.getByRole("table");
  await expect(tabel.getByRole("row", { name: /Lotte/ })).toContainText("Anna");
  await expect(tabel.getByRole("row", { name: /Lotte/ })).toContainText("06 1234 5678");
  await expect(tabel.getByRole("row", { name: /Lotte/ })).toContainText(ouderA.email);

  await les.getByRole("link", { name: "Afdrukken" }).click();
  await expect(page.getByText("Lotte Proef")).toBeVisible();
  await expect(page.getByText("Sem Proef")).toBeVisible();
  const tekst = await page.locator("main").innerText();
  expect(tekst).not.toContain(ouderA.email);
  expect(tekst).not.toContain("1234 5678");
  expect(tekst).not.toContain("Anna");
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
  for (const tabel of ["profielen", "kinderen", "boekingen"]) {
    const anon = await rest(`${tabel}?select=*`);
    expect([200, 401, 403]).toContain(anon.status);
    if (anon.status === 200) expect(await anon.json()).toEqual([]);
  }
  const tokenB = await tokenVoor(ouderB.email, ouderB.wachtwoord);
  const kinderen = (await (await rest("kinderen?select=voornaam", tokenB)).json()) as { voornaam: string }[];
  expect(kinderen.map((k) => k.voornaam).sort()).toEqual(["Bo", "Mees"]);
  const profielen = (await (await rest("profielen?select=voornaam", tokenB)).json()) as { voornaam: string }[];
  expect(profielen.map((p) => p.voornaam)).toEqual(["Bram"]);
  const rooster = await rest("rpc/beheer_rooster", tokenB, { method: "POST", body: "{}" });
  expect(rooster.ok).toBe(false);
  // Het openbare aanbod toont alleen aantallen, geen namen.
  const aanbod = await (await rest("rpc/aanbod", undefined, { method: "POST", body: "{}" })).text();
  expect(aanbod).not.toMatch(/Lotte|Anna|example\.com/);
  expect(stack.API_URL).toContain("127.0.0.1");
});

import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { maakAccount, sql, testWachtwoord, uniek } from "./stack";

// Kalender in /beheer: lessen per maand zien en vanaf een lege dag een les toevoegen. Alleen tegen de lokale stack.
// Eigen voorvoegsel e2k-, zodat deze test en accounts.spec.ts elkaars accounts niet opruimen.
test.describe.configure({ mode: "serial" });

const beheerder = { email: `e2k-beheer-${uniek()}@example.com`, wachtwoord: testWachtwoord() };
// De testles: dinsdag 12 januari 2027 om 16:15 Nederlandse tijd. Op dat tijdstip staat er geen proefles.
const TESTLES_UTC = "2027-01-12 15:15:00+00";
/** Map voor schermafbeeldingen; zonder deze variabele maakt de test er geen. */
const BEELDMAP = process.env.KALENDER_BEELDMAP;

function ruimOp() {
  sql(`
    delete from public.lesmomenten where begint_op = '${TESTLES_UTC}';
    delete from public.beheerders where email like 'e2k-%@example.com';
    delete from auth.users where email like 'e2k-%@example.com';`);
}

test.beforeAll(async () => {
  ruimOp();
  await maakAccount(beheerder.email, beheerder.wachtwoord);
  sql(`insert into public.beheerders (email) values ('${beheerder.email}');`);
});

test.afterAll(() => ruimOp());

/** Wacht tot Turnstile een token heeft gegeven (alleen als de widget op de pagina staat). */
async function wachtOpCaptcha(page: Page) {
  const veld = page.locator('input[name="cf-turnstile-response"]');
  await page.waitForTimeout(200);
  if (await veld.count()) await expect(veld.first()).toHaveValue(/.+/, { timeout: 15_000 });
}

/** Schermafbeelding van de kalender met wat rand eromheen (op een telefoon loopt het raster door in de rand van de kaart). */
async function maakBeeld(page: Page, naam: string) {
  if (!BEELDMAP) return;
  await page.mouse.move(0, 0);
  await page.waitForTimeout(800); // het zachte scrollen is dan klaar
  const vak = (await page.getByTestId("kalender").boundingBox())!;
  const scrollY = await page.evaluate(() => window.scrollY);
  const x = Math.max(0, vak.x - 24);
  await page.screenshot({
    path: path.join(BEELDMAP, naam),
    fullPage: true,
    clip: { x, y: vak.y + scrollY - 16, width: Math.min(vak.width + 48, page.viewportSize()!.width - x), height: vak.height + 32 },
  });
}

/** Logt in op /beheer en bladert naar januari 2027. */
async function naarJanuari(page: Page) {
  await page.goto("/beheer");
  await page.getByLabel("E-mailadres").fill(beheerder.email);
  await page.getByLabel("Wachtwoord").fill(beheerder.wachtwoord);
  await wachtOpCaptcha(page);
  await page.getByRole("button", { name: "Inloggen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kalender" })).toBeVisible();
  const maand = page.getByTestId("kalender-maand");
  for (let i = 0; i < 24 && (await maand.textContent()) !== "januari 2027"; i++) {
    await page.getByRole("button", { name: "Volgende maand" }).click();
  }
  await expect(maand).toHaveText("januari 2027");
}

test("Judith ziet de lessen van januari en voegt vanaf een lege dag een les toe", async ({ page }) => {
  await naarJanuari(page);
  const kalender = page.getByTestId("kalender");

  // De proeflessen staan erin: woensdag twee lessen, donderdag een.
  await expect(kalender.getByRole("button", { name: /^woensdag 13 januari, 2 lessen/ })).toBeVisible();
  await expect(kalender.getByRole("button", { name: /^donderdag 14 januari, 1 les/ })).toBeVisible();
  const kids = kalender.locator("[data-les]").filter({ hasText: "Kids Studio" }).first();
  await expect(kids).toContainText("14:00");
  await expect(kids).toContainText(/\d\/6/); // bezetting uit beheer_rooster
  await expect(kalender.getByRole("list", { name: "Legenda" })).toContainText("Kinderen");

  // Tik op een les: die klapt open in de lijst eronder.
  await kids.click();
  const rij = page.locator("li[id^='les-']").filter({ hasText: "Kids Studio" }).filter({ hasText: "woensdag 13 januari" });
  await expect(rij.getByRole("button", { name: /Kids Studio/ })).toHaveAttribute("aria-expanded", "true");
  await expect(rij).toBeInViewport();

  // Tik op een lege dag: de datum staat in het formulier en het formulier heeft de focus.
  await kalender.getByRole("button", { name: /^dinsdag 12 januari, geen lessen/ }).click();
  const formulier = page.locator("form").filter({ hasText: "Les toevoegen" });
  await expect(formulier.getByLabel("Datum")).toHaveValue("2027-01-12");
  await expect(formulier).toBeInViewport();
  await expect(formulier.getByRole("combobox")).toBeFocused();

  // Les toevoegen: hij verschijnt in de kalender.
  await formulier.getByRole("combobox").selectOption({ label: "Kids Studio" });
  await formulier.getByLabel("Tijd").fill("16:15");
  await formulier.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByText("Kids Studio op dinsdag 12 januari om 16:15 staat in de agenda.")).toBeVisible();
  await expect(kalender.getByRole("button", { name: /^dinsdag 12 januari, 1 les/ })).toBeVisible();
  const nieuw = kalender.locator("[data-les]").filter({ hasText: "16:15" });
  await expect(nieuw).toContainText("Kids Studio");
  expect(sql(`select count(*) from public.lesmomenten where begint_op = '${TESTLES_UTC}'`)).toBe("1");

  // Met het toetsenbord: pijl naar rechts gaat naar de volgende dag.
  await kalender.getByRole("button", { name: /^dinsdag 12 januari/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(kalender.getByRole("button", { name: /^woensdag 13 januari/ })).toBeFocused();

  await maakBeeld(page, "kalender-breed.png");
});

test("op een telefoon blijft de kalender bruikbaar", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await naarJanuari(page);
  const kalender = page.getByTestId("kalender");

  // Geen blokjes maar stippen; de dagen zijn groot genoeg om te tikken en de pagina schuift niet opzij.
  const woensdag = kalender.getByRole("button", { name: /^woensdag 13 januari, 2 lessen/ });
  await expect(woensdag).toBeVisible();
  await expect(kalender.locator("[data-les]").first()).toBeHidden();
  const vak = await woensdag.boundingBox();
  expect(vak!.width).toBeGreaterThanOrEqual(44);
  expect(vak!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Tik op een dag: de lessen van die dag staan eronder.
  await woensdag.click();
  const dag = page.getByTestId("kalender-dag");
  await expect(dag.getByRole("heading", { name: "woensdag 13 januari" })).toBeVisible();
  await expect(dag.getByRole("button", { name: /^Kids Studio, woensdag 13 januari om 14:00/ })).toBeVisible();
  await expect(dag.getByRole("button", { name: "Les toevoegen op deze dag" })).toBeVisible();

  await maakBeeld(page, "kalender-smal.png");
});

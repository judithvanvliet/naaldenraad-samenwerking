import { expect, test } from "@playwright/test";

// Klikbare proefversie voor Judith (vite build --mode proef, alles in de browser).
// Draaien: npm run build:proef, npx vite preview --mode proef --port 8197, dan
//   E2E_BASIS=http://localhost:8197/proef/ npx playwright test e2e/proef.spec.ts
test.skip(!process.env.E2E_BASIS?.includes("/proef"), "alleen tegen de proefbuild");

test("ouder registreert, meldt twee kinderen aan, meldt er een af; Judith ziet het rooster", async ({ page }) => {
  const extern: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost") extern.push(r.url());
  });
  page.on("dialog", (d) => d.accept());

  await page.goto("./#/boeken");
  const workshop = page.getByRole("listitem").filter({ hasText: "Proefworkshop kinderen" }).filter({ hasText: "10:00 – 11:00" }).last();
  await expect(workshop).toContainText("Nog 6 plekken");
  await workshop.getByRole("button", { name: "Kinderen aanmelden" }).click();
  await page.getByRole("link", { name: "Account aanmaken" }).click();

  await page.getByLabel("Voornaam").fill("Anna");
  await page.getByLabel("Achternaam").fill("Proef");
  await page.getByLabel("E-mailadres").fill("anna@example.com");
  await page.getByLabel("Telefoonnummer").fill("06 1234 5678");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("een lange zin als wachtwoord");
  await page.getByLabel("Herhaal wachtwoord").fill("een lange zin als wachtwoord");
  await page.getByLabel(/privacyverklaring/).check();
  await page.getByRole("button", { name: "Account aanmaken" }).click();
  await expect(page.getByRole("heading", { name: "Kijk in je mailbox" })).toBeVisible();
  await page.getByRole("button", { name: /doe alsof je op de link/ }).click();
  // Net als na de echte mail: via Mijn account terug naar de agenda, waar de ouder begon.
  await page.waitForURL(/#\/boeken$/);

  // Terug naar de agenda (het doel van voor het registreren); kind toevoegen op Mijn account.
  await page.goto("./#/account");
  for (const naam of ["Lotte", "Sem"]) {
    await page.getByLabel("Voornaam van je kind").fill(naam);
    await page.getByRole("button", { name: "Kind toevoegen" }).click();
    await expect(page.getByText(`${naam} is toegevoegd.`)).toBeVisible();
  }
  await page.getByRole("link", { name: "Naar de agenda" }).click();
  await workshop.getByRole("button", { name: "Kinderen aanmelden" }).click();
  await page.getByRole("checkbox", { name: "Lotte" }).check();
  await page.getByRole("checkbox", { name: "Sem" }).check();
  await page.getByRole("button", { name: "Aanmelden", exact: true }).click();
  await expect(page.getByText("Lotte en Sem staan erbij voor Proefworkshop kinderen")).toBeVisible();
  await expect(workshop).toContainText("Nog 4 plekken");

  // Na herladen staat alles er nog (opgeslagen in deze browser).
  await page.reload();
  await expect(workshop).toContainText("Nog 4 plekken");

  await page.goto("./#/account");
  await page.getByRole("listitem").filter({ hasText: "Lotte" }).filter({ hasText: "Proefworkshop" }).getByRole("button", { name: "Afmelden" }).click();
  await expect(page.getByText("Lotte is afgemeld.")).toBeVisible();
  await page.getByRole("button", { name: "Uitloggen" }).click();

  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  await expect(page.getByRole("heading", { name: "Rooster en deelnemers" })).toBeVisible();
  await page.getByRole("button", { name: /Proefworkshop kinderen/ }).first().click();
  await expect(page.getByText("kind van Anna Proef · 06 1234 5678").first()).toBeVisible();

  expect(extern, "geen verzoeken buiten de proefsite").toEqual([]);
});

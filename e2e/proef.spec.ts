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

test("account boekt een les, betaalt, ziet les en betaalbewijs; koopt een strippenkaart; Judith ziet het in de kalender", async ({ page }) => {
  const extern: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.hostname !== "localhost") extern.push(r.url());
  });
  page.on("dialog", (d) => d.accept());

  await page.goto("./#/registreren");
  await page.getByLabel("Voornaam").fill("Bram");
  await page.getByLabel("Achternaam").fill("Proef");
  await page.getByLabel("E-mailadres").fill("bram@example.com");
  await page.getByLabel("Telefoonnummer").fill("06 1234 5678");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("een lange zin als wachtwoord");
  await page.getByLabel("Herhaal wachtwoord").fill("een lange zin als wachtwoord");
  await page.getByLabel(/privacyverklaring/).check();
  await page.getByRole("button", { name: "Account aanmaken" }).click();
  await page.getByRole("button", { name: /doe alsof je op de link/ }).click();
  await page.waitForURL(/#\/account$/);
  await expect(page.getByText("Je hebt nog geen les of strippenkaart gekocht.")).toBeVisible();

  // Losse les boeken: naam en adres komen uit het account, betalen gaat via het nagebootste betaalscherm.
  await page.goto("./#/boeken");
  // De agenda is een lijst van dagen met per dag een lijst van lessen: alleen de binnenste regels tellen.
  const lessen = page.getByRole("listitem").filter({ hasText: "Werken aan je eigen project" }).filter({ hasNot: page.getByRole("listitem") });
  await lessen.first().getByRole("button", { name: "Losse les" }).click();
  await expect(page.getByLabel("Voornaam")).toHaveValue("Bram");
  await expect(page.getByLabel("E-mailadres")).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByRole("heading", { name: "Je les is geboekt" })).toBeVisible();

  // In het account: de les en het betaalbewijs met het eerste nummer van het jaar.
  await page.goto("./#/account");
  const mijn = page.getByRole("region", { name: "Mijn lessen en strippenkaarten" });
  await expect(mijn.getByRole("list", { name: "Komende lessen" }).getByRole("listitem")).toHaveCount(1);
  const nummer = `${new Date().getFullYear()}-0001`;
  const facturen = page.getByRole("region", { name: "Betalingen en facturen" });
  await expect(facturen.getByRole("listitem")).toContainText(`Betaalbewijs ${nummer}`);
  await expect(facturen.getByRole("listitem")).toContainText("€ 35,00");
  await facturen.getByRole("link", { name: "Bekijken en afdrukken" }).click();
  await expect(page.getByText(`Nummer ${nummer}`)).toBeVisible();
  await expect(page).toHaveTitle(`Betaalbewijs ${nummer} – Naald&Raad`);
  await expect(page.getByRole("button", { name: "Afdrukken of opslaan als pdf" })).toBeVisible();

  // Strippenkaart kopen en daarmee de volgende les boeken.
  await page.goto("./#/boeken");
  await page.getByRole("tab", { name: "Strippenkaart of cursus kopen" }).click();
  await page.getByRole("listitem").filter({ hasText: "Strippenkaart 5 lessen" }).first().getByRole("button", { name: "Kopen" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByRole("heading", { name: "Je strippenkaart staat klaar" })).toBeVisible();
  await page.goto("./#/boeken");
  await expect(page.getByText("nog 5 strippen")).toBeVisible();
  await expect(lessen.first()).toContainText("Je staat erbij");
  await lessen.nth(1).getByRole("button", { name: "Boek met strip" }).click();
  await expect(page.getByText("Er is één strip van je kaart gegaan.")).toBeVisible();
  await expect(page.getByText("nog 4 strippen")).toBeVisible();

  await page.goto("./#/account");
  await expect(mijn.getByRole("list", { name: "Komende lessen" }).getByRole("listitem")).toHaveCount(2);
  await expect(mijn.getByRole("list", { name: "Strippenkaarten" })).toContainText("Strippenkaart 5 lessen");
  await expect(facturen.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Uitloggen" }).click();

  // Judith: de kalender van januari toont de bezetting, en de deelnemer staat in de lijst.
  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  await expect(page.getByRole("heading", { name: "Kalender" })).toBeVisible();
  const maand = page.getByTestId("kalender-maand");
  for (let i = 0; i < 24 && (await maand.textContent()) !== "januari 2027"; i++) {
    await page.getByRole("button", { name: "Volgende maand" }).click();
  }
  const kalender = page.getByTestId("kalender");
  await expect(kalender.getByRole("button", { name: /^woensdag 13 januari, 2 lessen/ })).toBeVisible();
  const eigen = kalender.locator("[data-les]").filter({ hasText: "Werken aan je eigen project" }).first();
  await expect(eigen).toContainText("1/8");
  await eigen.click();
  const rij = page.locator("li[id^='les-']").filter({ hasText: "Werken aan je eigen project" }).first();
  await expect(rij).toContainText("Bram");
  await expect(rij).toContainText("losse les");

  expect(extern, "geen verzoeken buiten de proefsite").toEqual([]);
});

test("zonder account: cursus boeken, een les verzetten en afzeggen, en een mislukte betaling geeft de plek vrij", async ({ page }) => {
  const betaal = async (uitkomst: string) => {
    await page.getByLabel("Voornaam").fill("Carla");
    await page.getByLabel("E-mailadres").fill("carla@example.com");
    await page.getByRole("button", { name: "Naar betalen" }).click();
    await page.getByRole("button", { name: uitkomst }).click();
  };
  const kids = page.getByRole("listitem").filter({ hasText: "Kids Studio" }).filter({ hasNot: page.getByRole("listitem") });

  // Een mislukte betaling: de plek komt terug.
  await page.goto("./#/boeken");
  await kids.first().getByRole("button", { name: "Losse les" }).click();
  await betaal("Betaling mislukt");
  await page.goto("./#/boeken");
  await expect(kids.first()).toContainText("Nog 6 plekken");

  // De cursus als geheel: zes lessen in Mijn lessen, niet zelf af te zeggen.
  // Lessen boeken en kopen staan in twee delen; de agenda is het eerste deel.
  await expect(page.getByRole("tab", { name: "Lessen boeken" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Strippenkaart of cursus kopen" }).click();
  await expect(page.getByRole("heading", { name: "Agenda" })).toBeHidden();
  await page.getByRole("button", { name: "Boek de cursus" }).click();
  await betaal("Betaling geslaagd");
  await expect(page.getByRole("heading", { name: "Je cursus is geboekt" })).toBeVisible();
  await page.getByRole("link", { name: "Naar Mijn lessen" }).click();
  await expect(page.getByRole("heading", { name: "Je komende lessen" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Kleding herstellen en (ver)maken" })).toHaveCount(6);
  await expect(page.getByRole("button", { name: "Afzeggen" })).toHaveCount(0);

  // Een losse les verzetten naar de week erna en daarna afzeggen.
  await page.goto("./#/boeken");
  await kids.first().getByRole("button", { name: "Losse les" }).click();
  await betaal("Betaling geslaagd");
  await page.getByRole("link", { name: "Naar Mijn lessen" }).click();
  await page.getByRole("button", { name: "Verzetten" }).click();
  await page.getByRole("button", { name: "Hierheen" }).first().click();
  await expect(page.getByText(/Verzet naar Kids Studio, woensdag 20 januari/)).toBeVisible();
  await page.getByRole("button", { name: "Afzeggen" }).click();
  await page.getByRole("button", { name: "Ja, zeg af" }).click();
  await expect(page.getByText("Je hebt Kids Studio afgezegd. Het lesgeld krijg je niet terug.")).toBeVisible();
});

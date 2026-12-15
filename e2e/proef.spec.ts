import { expect, test, type Page } from "@playwright/test";

// Klikbare proefversie voor Judith (vite build --mode proef, alles in de browser).
// Draaien: npm run build:proef, npx vite preview --mode proef --port 8197, dan
//   E2E_BASIS=http://localhost:8197/proef/ npx playwright test e2e/proef.spec.ts
test.skip(!process.env.E2E_BASIS?.includes("/proef"), "alleen tegen de proefbuild");

/** Telefoon, tablet, laptop en breed scherm: niets mag buiten beeld vallen (geen zijwaarts scrollen). */
/**
 * Op een breed scherm is de agenda een kalender. Blader naar de maand waarin deze les staat, klik op de n-de
 * en geef de les terug zoals die onder de kalender staat.
 */
const lesOp = async (page: Page, naam: string, n = 0) => {
  const kalender = page.getByTestId("agenda-kalender");
  const lessen = kalender.locator("[data-les]").filter({ hasText: naam });
  await expect(kalender).toBeVisible();
  for (let i = 0; i < 6 && (await lessen.count()) === 0; i++) await kalender.getByRole("button", { name: "Volgende maand" }).click();
  await lessen.nth(n).click();
  return page.getByRole("list", { name: /^Lessen op / }).getByRole("listitem").filter({ hasText: naam }).first();
};
const alsJudith = async (page: Page) => {
  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  await expect(page.getByRole("heading", { name: "Rooster en deelnemers" })).toBeVisible();
};

/** Boeken kan alleen met een account. Maakt er een aan vanaf het huidige scherm (Account aanmaken) en bevestigt het. */
const registreer = async (page: Page, naam: string) => {
  await page.getByLabel("Voornaam").fill(naam);
  await page.getByLabel("Achternaam").fill("Proef");
  await page.getByLabel("E-mailadres").fill(`${naam.toLowerCase()}@example.com`);
  await page.getByLabel("Telefoonnummer").fill("06 1234 5678");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("een lange zin als wachtwoord");
  await page.getByLabel("Herhaal wachtwoord").fill("een lange zin als wachtwoord");
  await page.getByLabel(/privacyverklaring/).check();
  await page.getByRole("button", { name: "Account aanmaken" }).click();
  await page.getByRole("button", { name: /doe alsof je op de link/ }).click();
};
const logUit = async (page: Page) => {
  await page.goto("./#/account");
  await page.getByRole("button", { name: "Uitloggen" }).click();
  await expect(page.getByRole("heading", { name: "Lessen boeken" })).toBeVisible();
};
const alsKlant = async (page: Page, naam: string) => {
  await page.goto("./#/registreren");
  await registreer(page, naam);
  await page.waitForURL(/#\/account$/);
};

const SCHERMEN = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
];
async function pastOpElkScherm(page: import("@playwright/test").Page, wat: string) {
  for (const s of SCHERMEN) {
    await page.setViewportSize(s);
    const teBreed = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(teBreed, `${wat} op ${s.width} px breed: geen zijwaarts scrollen`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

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
  await (await lesOp(page, "Werken aan je eigen project")).getByRole("button", { name: "Losse les" }).click();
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
  await page.getByRole("tab", { name: "Strippenkaart kopen" }).click();
  await page.getByRole("listitem").filter({ hasText: "Strippenkaart 5 lessen" }).first().getByRole("button", { name: "Kopen" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByRole("heading", { name: "Je strippenkaart staat klaar" })).toBeVisible();
  await page.goto("./#/boeken");
  await expect(page.getByText("nog 5 strippen")).toBeVisible();
  await expect(await lesOp(page, "Werken aan je eigen project")).toContainText("Je staat erbij");
  await (await lesOp(page, "Werken aan je eigen project", 1)).getByRole("button", { name: "Boek met strip" }).click();
  await expect(page.getByText("Er is één strip van je kaart gegaan.")).toBeVisible();
  await expect(page.getByText("nog 4 strippen")).toBeVisible();

  await page.goto("./#/account");
  await expect(mijn.getByRole("list", { name: "Komende lessen" }).getByRole("listitem")).toHaveCount(2);
  await expect(mijn.getByRole("list", { name: "Strippenkaarten" })).toContainText("Strippenkaart 5 lessen");
  await expect(facturen.getByRole("listitem")).toHaveCount(2);
  await pastOpElkScherm(page, "Mijn account");
  // Op een breed scherm staan de blokken van het account in twee kolommen.
  await page.setViewportSize({ width: 1440, height: 900 });
  const links = await mijn.boundingBox();
  const rechts = await page.getByRole("region", { name: "Mijn kinderen" }).boundingBox();
  expect(rechts!.x, "kinderen staan naast de lessen").toBeGreaterThan(links!.x + links!.width);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`./#/account/factuur/${nummer}`);
  await expect(page.getByText(`Nummer ${nummer}`)).toBeVisible();
  await pastOpElkScherm(page, "Betaalbewijs");
  await page.goto("./#/boeken");
  await pastOpElkScherm(page, "Agenda");
  await page.getByRole("tab", { name: "Strippenkaart kopen" }).click();
  await pastOpElkScherm(page, "Kopen");
  await page.goto("./#/account");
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
  await pastOpElkScherm(page, "Beheer met het rooster open");

  // Dashboard: blokken open en dicht, en het menu brengt je naar een blok.
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("button", { name: "Alle blokken sluiten" }).click();
  await expect(page.getByRole("heading", { name: "Kalender" })).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("button", { name: "Aanmeldingen" }).click();
  await expect(page.getByRole("button", { name: "Aanmeldingen", expanded: true })).toBeVisible();
  for (const blok of ["Rooster en deelnemers", "Mail", "Cursussen", "Kortingsacties", "Lessen op de site", "Foto's op de site", "Accounts", "Wachtwoord"]) {
    await page.getByRole("button", { name: blok, exact: true, expanded: false }).click();
  }
  await expect(page.getByRole("heading", { name: "Kalender" })).toBeVisible();
  await pastOpElkScherm(page, "Beheer met alle blokken open");
  // Na herladen staan dezelfde blokken open.
  await page.reload();
  await expect(page.getByRole("button", { name: "Foto's op de site", expanded: true })).toBeVisible();

  expect(extern, "geen verzoeken buiten de proefsite").toEqual([]);
});

test("Judith leest mail, antwoordt, haalt nieuwe mail op en handelt een gesprek af", async ({ page }) => {
  // Eerst breed, met lijst en gesprek naast elkaar; de telefoonweergave komt aan het eind.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  const mailKop = page.getByRole("button", { name: "Mail", exact: true });
  await expect(mailKop).toHaveAccessibleDescription(/1 gesprek met nieuwe mail/);
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("button", { name: "Mail" }).click();
  await expect(mailKop).toHaveAttribute("aria-expanded", "true");

  const gesprekken = page.getByRole("list", { name: "Gesprekken" });
  // Afgehandelde mail staat standaard niet in de lijst.
  await expect(gesprekken.getByRole("button")).toHaveCount(1);
  await gesprekken.getByRole("button", { name: /Kids Studio/ }).click();
  await expect(page.getByRole("heading", { name: "Stof meenemen naar de Kids Studio?" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Berichten" })).toContainText("Moet ze zelf stof meenemen");
  await expect(mailKop).not.toHaveAccessibleDescription(/nieuwe mail/);

  await page.getByRole("button", { name: "Versturen" }).click();
  await expect(page.getByRole("alert")).toHaveText("Schrijf eerst een antwoord.");
  await page.getByLabel("Je antwoord").fill("Hoi Sanne,\nEr is genoeg stof, ze hoeft niets mee te nemen.\nJudith");
  await page.getByRole("button", { name: "Versturen" }).click();
  await expect(page.getByText("In de proefversie gaat er geen mail weg.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Berichten" }).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByRole("list", { name: "Berichten" })).toContainText("ze hoeft niets mee te nemen");

  await page.getByRole("button", { name: "Nieuwe mail ophalen" }).click();
  await expect(page.getByText(/1 nieuw bericht opgehaald\. 1 mail van mensen zonder account staat alleen in je gewone mailbox\./)).toBeVisible();
  await expect(gesprekken.getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: "Nieuwe mail ophalen" }).click();
  await expect(page.getByText("Geen nieuwe mail.")).toBeVisible();

  await page.getByRole("button", { name: "Markeer als afgehandeld" }).click();
  await expect(page.getByText("Het gesprek is afgehandeld.")).toBeVisible();
  await expect(gesprekken.getByRole("button", { name: /Kids Studio/ })).toBeHidden();
  await page.getByLabel("Ook afgehandelde mail tonen").check();
  await expect(gesprekken.getByRole("button")).toHaveCount(3);
  await pastOpElkScherm(page, "Mail met een open gesprek");

  // Op de telefoon staat de lijst of het gesprek in beeld, met een knop terug.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(gesprekken).toBeHidden();
  await page.getByRole("button", { name: "Terug naar alle mail" }).click();
  await expect(gesprekken).toBeVisible();
  await gesprekken.getByRole("button", { name: /Strippenkaart/ }).click();
  await expect(page.getByText("Met bijlage. Die staat alleen in je gewone mailbox.")).toBeVisible();
  await pastOpElkScherm(page, "Mail op de telefoon");
});

test("zonder account kun je niet boeken; na het registreren kom je terug bij je keuze", async ({ page }) => {
  // Les, strippenkaart en cursus vragen alle drie om een account, zonder veld voor naam of e-mailadres.
  const vraagtOmAccount = async () => {
    await expect(page.getByRole("heading", { name: "Log in om te boeken" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Inloggen" }).last()).toBeVisible();
    await expect(page.getByLabel("E-mailadres")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Naar betalen" })).toHaveCount(0);
  };
  await page.goto("./#/boeken?deel=kaart");
  await page.getByRole("button", { name: "Kopen", exact: true }).first().click();
  await vraagtOmAccount();
  await page.goto("./#/boeken?deel=cursus");
  await page.getByRole("button", { name: "Boek de cursus" }).click();
  await vraagtOmAccount();
  await page.goto("./#/boeken");
  await (await lesOp(page, "Werken aan je eigen project", 1)).getByRole("button", { name: "Losse les" }).click();
  await vraagtOmAccount();
  await pastOpElkScherm(page, "Log in om te boeken");
  if (process.env.BEELDMAP) await page.screenshot({ path: `${process.env.BEELDMAP}/account-nodig.png` });

  // Terug bij dezelfde les, en dan kan het wel.
  await page.getByRole("link", { name: "Account aanmaken" }).click();
  await registreer(page, "Tess");
  await page.waitForURL(/#\/boeken\?les=proef-les-eigen-2027-01-21$/);
  await page.getByRole("list", { name: /^Lessen op / }).getByRole("button", { name: "Losse les" }).first().click();
  await expect(page.getByLabel("Voornaam")).toHaveValue("Tess");
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByRole("button", { name: "Betaling geslaagd" })).toBeVisible();

  // Judith is op het beheer ingelogd en heeft daar geen klantaccount.
  await logUit(page);
  await alsJudith(page);
  await page.goto("./#/boeken?deel=cursus");
  await page.getByRole("button", { name: "Boek de cursus" }).click();
  await expect(page.getByRole("heading", { name: "Boeken met een eigen account" })).toBeVisible();
});

test("met een account: cursus boeken, een les verzetten en afzeggen, en een mislukte betaling geeft de plek vrij", async ({ page }) => {
  await alsKlant(page, "Carla");
  const betaal = async (uitkomst: string) => {
    await page.getByRole("button", { name: "Naar betalen" }).click();
    await page.getByRole("button", { name: uitkomst }).click();
  };

  // Een mislukte betaling: de plek komt terug.
  await page.goto("./#/boeken");
  await (await lesOp(page, "Kids Studio")).getByRole("button", { name: "Losse les" }).click();
  await betaal("Betaling mislukt");
  await page.goto("./#/boeken");
  await expect(await lesOp(page, "Kids Studio")).toContainText("Nog 6 plekken");

  // De cursus als geheel: zes lessen in Mijn lessen, niet zelf af te zeggen.
  // Een les boeken, een strippenkaart en een cursus kopen zijn drie delen; de agenda is het eerste.
  await expect(page.getByRole("tab", { name: "Les boeken" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Cursus kopen" }).click();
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
  await (await lesOp(page, "Kids Studio")).getByRole("button", { name: "Losse les" }).click();
  await betaal("Betaling geslaagd");
  await page.getByRole("link", { name: "Naar Mijn lessen" }).click();
  await page.getByRole("button", { name: "Verzetten" }).click();
  await page.getByRole("button", { name: "Hierheen" }).first().click();
  await expect(page.getByText(/Verzet naar Kids Studio, woensdag 20 januari/)).toBeVisible();
  await page.getByRole("button", { name: "Afzeggen" }).click();
  await page.getByRole("button", { name: "Ja, zeg af" }).click();
  await expect(page.getByText("Je hebt Kids Studio afgezegd. Het lesgeld krijg je niet terug.")).toBeVisible();
});

test("Judith plant een les op een kwartier; een andere minuut wordt geweigerd", async ({ page }) => {
  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  await expect(page.getByRole("heading", { name: "Rooster en deelnemers" })).toBeVisible();

  const formulier = page.locator("form").filter({ has: page.getByRole("heading", { name: "Les toevoegen" }) });
  const tijd = formulier.getByLabel("Tijd");
  await expect(tijd).toHaveAttribute("step", "900");
  await formulier.getByLabel("Les").selectOption({ label: "Kids Studio" });
  await formulier.getByLabel("Datum").fill("2027-01-13");

  await tijd.fill("10:10");
  await formulier.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByText("Een les begint op een heel uur, een half uur of een kwartier")).toBeVisible();

  await tijd.fill("10:15");
  await formulier.getByRole("button", { name: "Toevoegen" }).click();
  await expect(page.getByText(/Kids Studio op .* om 10:15 staat in de agenda/)).toBeVisible();
});

test("openingsacties: kaart van drie, korting op een strippenkaart en een code voor een volgende les; Judith zet een actie uit", async ({ page }) => {
  const extern: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).hostname !== "localhost") extern.push(r.url());
  });

  await alsKlant(page, "Lies");
  // Strippenkaarten: de actiekaart van drie en de korting op een gewone kaart.
  await page.goto("./#/boeken?deel=kopen");
  const kaarten = page.getByRole("region", { name: "Strippenkaarten" });
  await expect(kaarten.getByText("Op je eerste strippenkaart krijg je 15% korting.")).toBeVisible();
  const drie = kaarten.getByRole("listitem").filter({ hasText: /^Strippenkaart 3 lessen/ });
  await expect(drie).toContainText("Openingsactie");
  await expect(drie).toContainText("€ 99,00");
  await expect(drie).not.toContainText("Met openingskorting");
  const vijf = kaarten.getByRole("listitem").filter({ hasText: /^Strippenkaart 5 lessen/ });
  await expect(vijf).toContainText("Met openingskorting € 131,75");
  await vijf.getByRole("button", { name: "Kopen" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByRole("heading", { name: "€ 131,75" })).toBeVisible();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByRole("heading", { name: "Je strippenkaart staat klaar" })).toBeVisible();
  // Een tweede kaart op hetzelfde adres kost de gewone prijs.
  await page.goto("./#/boeken?deel=kopen");
  await vijf.getByRole("button", { name: "Kopen" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByRole("heading", { name: "€ 155,00" })).toBeVisible();
  await page.getByRole("button", { name: "Betaling mislukt" }).click();

  // Losse les betalen: daarna staat er een code op het scherm.
  await logUit(page);
  await alsKlant(page, "Mies");
  await page.goto("./#/boeken");
  await expect(page.getByText(/Openingsactie\. Betaal je een losse les, dan krijg je een code voor €\s15,00 korting/)).toBeVisible();
  await (await lesOp(page, "Werken aan je eigen project")).getByRole("button", { name: "Losse les" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  const code = (await page.getByTestId("kortingscode").textContent())!.trim();
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);

  // Een vriendin gebruikt de code: de les kost 15 euro minder. Een tweede keer kan niet.
  await logUit(page);
  await alsKlant(page, "Noor");
  await page.goto("./#/boeken");
  await (await lesOp(page, "Werken aan je eigen project", 1)).getByRole("button", { name: "Losse les" }).click();
  await page.getByLabel(/Kortingscode/).fill(`${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`);
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByRole("heading", { name: "€ 20,00" })).toBeVisible();
  await expect(page.getByText(/openingskorting 15,00 euro/)).toBeVisible();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByTestId("kortingscode")).toHaveCount(0);
  await logUit(page);
  await alsKlant(page, "Olga");
  await page.goto("./#/boeken");
  await (await lesOp(page, "Werken aan je eigen project", 2)).getByRole("button", { name: "Losse les" }).click();
  await page.getByLabel(/Kortingscode/).fill(code);
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByText("Deze kortingscode is al gebruikt.")).toBeVisible();

  await logUit(page);
  // Judith zet de kaart van drie uit: hij verdwijnt van de boekpagina.
  await page.goto("./#/beheer");
  await page.getByRole("button", { name: "Proefversie: log in als Judith" }).click();
  await page.getByRole("button", { name: "Kortingsacties", exact: true }).click();
  const actie = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Strippenkaart van drie lessen" }) });
  await actie.getByLabel("Actie aan").uncheck();
  await actie.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("Strippenkaart van drie lessen staat nu uit.")).toBeVisible();
  await expect(page.getByTestId("codes-telling")).toContainText("1 kortingscode uitgegeven, waarvan 1 gebruikt");
  await page.goto("./#/boeken?deel=kopen");
  await expect(page.getByRole("region", { name: "Strippenkaarten" })).toContainText("Strippenkaart 5 lessen");
  await expect(page.getByRole("region", { name: "Strippenkaarten" })).not.toContainText("Strippenkaart 3 lessen");
  await expect(page.getByRole("region", { name: "Strippenkaarten" })).not.toContainText("Openingsactie. Op je eerste strippenkaart krijg je 15% korting. De kaart van drie");

  expect(extern, "geen verzoeken buiten de proefsite").toEqual([]);
});

test("agenda: maand en week, filter op aanbod, een cursusles gaat naar de cursus; op de telefoon een lijst per dag", async ({ page }) => {
  await page.goto("./#/boeken");
  const kalender = page.getByTestId("agenda-kalender");
  const filter = page.getByRole("group", { name: "Wat wil je zien?" });
  for (let i = 0; i < 6 && (await page.getByTestId("agenda-titel").textContent()) !== "januari 2027"; i++) {
    await kalender.getByRole("button", { name: "Volgende maand" }).click();
  }
  await expect(kalender.locator("[data-les]").filter({ hasText: "Kleding herstellen" })).toHaveCount(2);
  await page.setViewportSize({ width: 1280, height: 900 });
  await pastOpElkScherm(page, "Agenda per maand");
  // Op de telefoonbreedte wordt het een lijst; terug op breed begint de kalender weer bij de eerste les.
  await lesOp(page, "Werken aan je eigen project");

  await kalender.getByRole("button", { name: "Week", exact: true }).click();
  await expect(page.getByTestId("agenda-titel")).toHaveText("11 januari tot en met 17 januari");
  await expect(kalender.locator("[data-les]")).toHaveCount(3);
  await pastOpElkScherm(page, "Agenda per week");

  // Alleen de Kids Studio, en dat filter werkt door bij de strippenkaarten.
  await filter.getByRole("button", { name: "Kids Studio" }).click();
  await expect(page).toHaveURL(/aanbod=kids-studio/);
  await expect(kalender.locator("[data-les]").filter({ hasText: "eigen project" })).toHaveCount(0);
  await page.getByRole("tab", { name: "Strippenkaart kopen" }).click();
  await expect(page.getByRole("region", { name: "Strippenkaarten" }).getByRole("listitem").filter({ hasText: /^Strippenkaart/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Toon alle kaarten" }).click();
  await expect(page.getByRole("region", { name: "Strippenkaarten" }).getByRole("listitem").filter({ hasText: /^Strippenkaart 5/ })).toHaveCount(1);

  // Een cursusles in de kalender brengt je bij de cursus zelf.
  await page.goto("./#/boeken?aanbod=cursussen");
  await kalender.locator("[data-les]").first().click();
  await expect(page.getByRole("tab", { name: "Cursus kopen" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#cursus-proef-cursus-kleding")).toBeFocused();

  // Telefoon: dagen onder elkaar, met een kop per maand.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#/boeken?aanbod=eigen-project");
  await expect(kalender).toHaveCount(0);
  const januari = page.getByRole("list", { name: "Dagen in januari 2027" });
  await januari.getByRole("button", { name: /donderdag 21 januari/ }).click();
  await expect(page.getByRole("list", { name: "Lessen op donderdag 21 januari" }).getByRole("button", { name: "Losse les" })).toBeVisible();
});

test("menu op de telefoon, de cursuspagina en de agenda in het account", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#/boeken");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByRole("navigation", { name: "Menu" });
  await menu.getByRole("button", { name: "Cursussen en lessen" }).click();
  await menu.getByRole("link", { name: "Kids Studio" }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { name: "Cursussen en lessen", level: 1 })).toBeVisible();
  await expect(page.getByText("Hier lees je wat elke cursus en les inhoudt.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kids Studio" })).toBeInViewport();
  await page.locator("#kids-studio").getByRole("link", { name: "Bekijk de lessen in de agenda" }).first().click();
  await expect(page.getByRole("button", { name: "Kids Studio", pressed: true })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.goto("./#/cursussen");
  await pastOpElkScherm(page, "Cursussen");

  await page.goto("./#/registreren");
  await page.getByLabel("Voornaam").fill("Dirk");
  await page.getByLabel("Achternaam").fill("Proef");
  await page.getByLabel("E-mailadres").fill("dirk@example.com");
  await page.getByLabel("Telefoonnummer").fill("06 1234 5678");
  await page.getByLabel("Wachtwoord", { exact: true }).fill("een lange zin als wachtwoord");
  await page.getByLabel("Herhaal wachtwoord").fill("een lange zin als wachtwoord");
  await page.getByLabel(/privacyverklaring/).check();
  await page.getByRole("button", { name: "Account aanmaken" }).click();
  await page.getByRole("button", { name: /doe alsof je op de link/ }).click();
  await page.waitForURL(/#\/account$/);
  await page.getByRole("button", { name: "Agenda", exact: true }).click();
  await pastOpElkScherm(page, "Account met de agenda open");
  const les = await lesOp(page, "Werken aan je eigen project", 1);
  await les.getByRole("link", { name: "Naar deze les" }).click();
  await expect(page).toHaveURL(/les=proef-les-eigen-2027-01-21/);
  await expect(page.locator("#agenda-proef-les-eigen-2027-01-21")).toBeFocused();
});

test("Judith past een cursus en een beschrijving aan en start een eigen actie; de klant ziet en betaalt dat", async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await alsJudith(page);
  await page.getByRole("button", { name: "Cursussen", exact: true }).click();
  const cursus = page.getByRole("form", { name: /^Cursus Kleding/ });
  await cursus.getByLabel("Prijs in euro").fill("199,50");
  await cursus.getByLabel("Plekken").fill("5");
  await cursus.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("Kleding herstellen en (ver)maken is opgeslagen.")).toBeVisible();
  await page.getByRole("button", { name: "Kids Studio", exact: true }).click();
  const tekst = page.getByRole("form", { name: "Beschrijving Kids Studio" });
  await tekst.getByLabel("Beschrijving").fill("Eerste alinea van Judith.\n\nTweede alinea.");
  await tekst.getByRole("button", { name: "Opslaan" }).click();
  await expect(page.getByText("De beschrijving van Kids Studio is opgeslagen.")).toBeVisible();

  await page.getByRole("button", { name: "Kortingsacties", exact: true }).click();
  await page.getByRole("button", { name: "Nieuwe actie" }).click();
  const actie = page.getByRole("form", { name: "Nieuwe actie" });
  await actie.getByRole("button", { name: "Actie starten" }).click();
  await expect(page.getByText("Geef de actie een naam.")).toBeVisible();
  await actie.getByLabel("Naam van de actie").fill("Nieuwjaarsactie");
  await actie.getByLabel("Geldt voor").selectOption({ label: "Cursussen" });
  await actie.getByLabel("Korting").fill("10");
  await actie.getByLabel("Laatste dag").fill("2027-12-31");
  await actie.getByRole("button", { name: "Actie starten" }).click();
  await expect(page.getByText("Nieuwjaarsactie loopt nu tot en met 31 december 2027.")).toBeVisible();
  await pastOpElkScherm(page, "Beheer met cursussen en acties open");

  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("navigation", { name: "Beheer" }).getByRole("button", { name: "Uitloggen" }).click();
  await alsKlant(page, "Evi");
  await page.goto("./#/cursussen?naar=kids-studio");
  await expect(page.locator("#kids-studio").getByText("Tweede alinea.")).toBeVisible();
  await page.goto("./#/boeken?deel=cursus");
  const blok = page.locator("#cursus-proef-cursus-kleding");
  await expect(page.getByText(/Nieuwjaarsactie\. Je krijgt 10% korting op een cursus/)).toBeVisible();
  await expect(blok).toContainText("€ 199,50");
  await expect(blok).toContainText("Met Nieuwjaarsactie € 179,55");
  await expect(blok).toContainText("Nog 5 plekken");
  await expect(blok).not.toContainText("biasband");
  await blok.getByRole("button", { name: "Boek de cursus" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await expect(page.getByRole("heading", { name: "€ 179,55" })).toBeVisible();
  await expect(page.getByText(/Nieuwjaarsactie, korting 19,95 euro/)).toBeVisible();

  // Een gebruikte actie blijft bewaard en kan wel uit.
  await logUit(page);
  await alsJudith(page);
  await page.getByRole("button", { name: "Nieuwjaarsactie verwijderen" }).click();
  await expect(page.getByText(/Deze actie is al gebruikt bij een betaling/)).toBeVisible();
  await page.getByRole("button", { name: "Nieuwjaarsactie uitzetten" }).click();
  await expect(page.getByText("Nieuwjaarsactie staat nu uit.")).toBeVisible();
  await page.goto("./#/boeken?deel=cursus");
  await expect(blok).toBeVisible();
  await expect(page.getByText("Nieuwjaarsactie")).toHaveCount(0);
});

test("Judith verplaatst een les en mailt de deelnemers, en opent het account vanuit een mail", async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await alsJudith(page);
  const rij = page.locator("#les-proef-les-1115");
  await rij.getByRole("button", { expanded: false }).click();
  const verplaats = async (tijd: string) => {
    await rij.getByLabel("Nieuwe datum").fill("2026-12-30");
    await rij.getByLabel("Nieuwe tijd").fill(tijd);
    await rij.getByRole("button", { name: "Les verplaatsen" }).click();
  };
  await verplaats("11:15");
  const vraag = page.getByRole("region", { name: "Wil je de deelnemer mailen?" });
  await expect(vraag.getByLabel("Je bericht")).toHaveValue(/verplaatst naar woensdag 30 december om 11:15/);
  await pastOpElkScherm(page, "Beheer met de vraag om te mailen");
  await vraag.getByRole("button", { name: "Niet mailen" }).click();
  await expect(page.getByText("Er is geen mail verstuurd.")).toBeVisible();
  await verplaats("13:00");
  await vraag.getByLabel("Je bericht").fill("We beginnen later.");
  await vraag.getByRole("button", { name: "Mail versturen" }).click();
  await expect(page.getByText(/In de proefversie gaat er geen mail weg/)).toBeVisible();
  await expect(vraag).toHaveCount(0);

  await page.getByRole("button", { name: "Mail", exact: true }).click();
  await page.getByRole("button", { name: "Nieuwe mail ophalen" }).click();
  const gesprekken = page.getByRole("list", { name: "Gesprekken" });
  await expect(gesprekken.getByRole("button")).toHaveCount(2);
  await page.getByRole("button", { name: /^Via de site/ }).click();
  await expect(gesprekken.getByRole("button")).toHaveCount(1);
  await page.getByRole("button", { name: /^Cursisten/ }).click();
  await gesprekken.getByRole("button", { name: /Sanne Voorbeeld/ }).click();
  await page.getByRole("button", { name: "Bekijk account" }).click();
  const klant = page.getByRole("region", { name: "Gegevens van Sanne Voorbeeld" });
  await expect(klant).toContainText("Fleur");
  await expect(klant).toContainText("Proefworkshop kinderen, woensdag 30 december om 13:00");
  await pastOpElkScherm(page, "Mail met het account open");
});

test("lesblokken en foto's uit het beheer staan op de site, ook na herladen", async ({ page }) => {
  await alsJudith(page);
  await page.getByRole("button", { name: "Lessen op de site", exact: true }).click();
  const blok = page.locator("#blok-lessen");
  await blok.getByRole("button", { name: /nieuw blok|blok toevoegen/i }).click();
  await blok.getByLabel("Titel").fill("Gordijnen maken");
  await blok.getByLabel("Tekst", { exact: true }).fill("Een ochtend gordijnen maken.");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 800;
    const x = c.getContext("2d")!;
    x.fillStyle = "#A31866";
    x.fillRect(0, 0, 1200, 800);
    return c.toDataURL("image/png").split(",")[1];
  });
  await blok.locator("input[type=file]").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await blok.getByLabel("Wat staat er op de foto?").fill("Roze stof");
  await blok.getByLabel(/Er staan geen herkenbare personen/).check();
  await blok.getByRole("button", { name: "Opslaan" }).click();
  await expect(blok.getByText('Blok "Gordijnen maken" is opgeslagen.')).toBeVisible();
  await page.getByRole("link", { name: "Lesblokken op de site" }).click();
  for (const keer of ["direct", "na herladen"]) {
    await expect(page.getByRole("heading", { name: "Gordijnen maken" }), keer).toBeVisible();
    const foto = page.getByAltText("Roze stof");
    await foto.scrollIntoViewIfNeeded();
    await expect.poll(() => foto.evaluate((i: HTMLImageElement) => i.naturalWidth), keer).toBe(900);
    await page.reload();
  }
  await page.getByRole("link", { name: "Boeken: Kids Studio" }).click();
  await expect(page).toHaveURL(/aanbod=kids-studio/);
});

test("Judith ziet alle accounts en deelnemers, zoekt iemand op en opent de gegevens", async ({ page }) => {
  // Eerst koopt iemand een cursus.
  await alsKlant(page, "Carla");
  await page.goto("./#/boeken?deel=cursus");
  await page.getByRole("button", { name: "Boek de cursus" }).click();
  await page.getByRole("button", { name: "Naar betalen" }).click();
  await page.getByRole("button", { name: "Betaling geslaagd" }).click();
  await expect(page.getByRole("heading", { name: "Je cursus is geboekt" })).toBeVisible();

  await logUit(page);
  await alsJudith(page);
  await page.getByRole("button", { name: "Accounts", exact: true }).click();
  const blok = page.locator("#blok-accounts");
  const lijst = blok.getByRole("list", { name: "Accounts" });
  await expect(lijst.getByRole("button")).toHaveCount(2);
  await expect(lijst).toContainText("6 komende lessen");
  // Iedereen heeft een account, dus er valt niets te filteren.
  await expect(blok.getByRole("button", { name: /^Zonder account/ })).toHaveCount(0);
  await blok.getByLabel("Zoeken").fill("fleur");
  await expect(blok.getByText("1 persoon")).toBeVisible();
  await lijst.getByRole("button", { name: /Sanne/ }).click();
  await expect(blok.getByRole("region", { name: "Gegevens van Sanne Voorbeeld" })).toContainText("Fleur");
  await pastOpElkScherm(page, "Beheer met een account open");
  if (process.env.BEELDMAP) {
    await blok.getByLabel("Zoeken").fill("");
    await blok.screenshot({ path: `${process.env.BEELDMAP}/accounts-breed.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await blok.screenshot({ path: `${process.env.BEELDMAP}/accounts-tel.png` });
  }
});

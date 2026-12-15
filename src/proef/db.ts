// Proefversie voor Judith: een nagebootste database in de browser.
// Alles blijft in localStorage van deze browser; er gaat niets naar een server.
// De spelregels volgen de migraties tot en met 20261215000100_overleg_judith: gratis kinderlessen,
// losse lessen, strippenkaarten, de cursus, nagebootst betalen, het account koppelen, facturen en de openingsacties.
// Alleen gebouwd met `vite build --mode proef`.

import { CURSUSINFO } from "@/lib/cursusinfo";

// v2: betaalde lessen, strippenkaarten, betalingen en facturen erbij. Een proef uit v1 begint opnieuw.
const SLEUTEL = "nr-proef-v2";

type Doelgroep = "kinderen" | "volwassenen";
export type Gebruiker = { id: string; email: string; wachtwoord: string; bevestigd: boolean; beheerder: boolean };
type Profiel = { id: string; voornaam: string; achternaam: string; telefoon: string; straat_huisnummer: string | null; postcode: string | null; woonplaats: string | null };
type Kind = { id: string; ouder_id: string; voornaam: string; aangemaakt_op: string };
type Lessoort = { id: string; naam: string; doelgroep: Doelgroep; strip_geldig: boolean; prijs_cent: number; duur_minuten: number; max_deelnemers: number };
type Lesmoment = { id: string; lessoort_id: string; begint_op: string; max_deelnemers: number; status: "gepland" | "afgezegd"; cursus_id: string | null };
type Boeking = {
  id: string;
  lesmoment_id: string;
  /** Gratis kinderles: de ouder (account) en het kind. */
  ouder_id: string | null;
  kind_id: string | null;
  /** Betaalde les: de klant uit het boekenmodel. */
  klant_id: string | null;
  betaalwijze: "gratis" | "los" | "strip" | "cursus";
  kaart_id: string | null;
  /** Bij een cursus: de betaling waarmee de hele reeks is geboekt. */
  deelname_id: string | null;
  status: string;
  aangemaakt_op: string;
};
type Klant = { id: string; voornaam: string; email: string; toegangscode: string };
type Kaartsoort = { id: string; naam: string; doelgroep: Doelgroep; strippen: number; prijs_cent: number; geldig_maanden: number; alleen_bij_actie?: boolean };
type ActieId = "kaart_drie" | "strip_procent" | "tweede_les";
type Actie = { id: ActieId; aan: boolean; tot: string | null; procent: number | null; korting_cent: number | null; code_geldig_dagen: number | null };
type Kortingscode = { id: string; code: string; bron_betaling_id: string; korting_cent: number; geldig_tot: string; gebruikt_door_betaling_id: string | null; aangemaakt_op: string };
type Kaart = { id: string; klant_id: string; kaartsoort_id: string; strippen_totaal: number; saldo: number; status: "wacht_op_betaling" | "actief" | "vervallen"; gekocht_op: string; geldig_tot: string };
type Cursus = { id: string; naam: string; prijs_cent: number; toelichting: string };
type BetaalStatus = "open" | "betaald" | "mislukt" | "afgebroken" | "verlopen" | "betaald_na_verlopen";
type Betaling = {
  id: string; klant_id: string; soort: "losse_les" | "strippenkaart" | "cursus"; bedrag_cent: number; status: BetaalStatus; verloopt_op: string;
  boeking_id: string | null; kaart_id: string | null; cursus_id: string | null;
  korting?: "strip_procent" | "tweede_les" | "eigen_actie" | null; korting_cent?: number; kortingscode_id?: string | null; actie_id?: string | null;
};
type Factuur = { nummer: string; jaar: number; volgnummer: number; betaling_id: string; klant_id: string; datum: string; naam: string; omschrijving: string; bedrag_cent: number };

export type Staat = {
  gebruikers: Gebruiker[];
  profielen: Profiel[];
  kinderen: Kind[];
  lessoorten: Lessoort[];
  lesmomenten: Lesmoment[];
  boekingen: Boeking[];
  klanten: Klant[];
  kaartsoorten: Kaartsoort[];
  kaarten: Kaart[];
  cursussen: Cursus[];
  betalingen: Betaling[];
  facturen: Factuur[];
  /** Welk account bij welke klant hoort (koppel_account). */
  koppelingen: { account_id: string; klant_id: string }[];
  /** Mail in het beheer. Ontbreekt in een proef van vóór het mailblok; dan maakt proefMail() hem aan. */
  mail?: ProefMail;
  /** Openingsacties. Ontbreken in een proef van vóór de acties; dan maakt proefActies() ze aan. */
  acties?: Actie[];
  kortingscodes?: Kortingscode[];
  /** Uit het overleg van 15 december. Ontbreken in een oudere proef; de functies hieronder maken ze aan als ze nodig zijn. */
  eigenActies?: EigenActie[];
  cursusteksten?: Cursustekst[];
  lesblokken?: Lesblok[];
  sitefotos?: Sitefoto[];
  /** Foto's als data-url, verkleind zodat ze in de opslag van de browser passen. */
  fotos?: Record<string, string>;
  sessie: string | null;
};

type EigenActie = { id: string; naam: string; geldt_voor: "losse_les" | "strippenkaart" | "cursus"; procent: number | null; korting_cent: number | null; tot: string; aan: boolean; aangemaakt_op: string };
type Cursustekst = {
  id: string; titel: string; opzet: string; voor_wie: string; inbegrepen: string; tekst: string;
  boeken_tekst: string | null; boeken_knop: string | null; boeken_url: string | null; zichtbaar: boolean; volgorde: number;
};
type Lesblok = { id: string; titel: string; tekst: string; foto_pad: string | null; foto_alt: string | null; foto_toestemming_op: string | null; zichtbaar: boolean; volgorde: number };
type Sitefoto = { id: string; foto_pad: string; foto_alt: string; toestemming_op?: string | null; zichtbaar: boolean; volgorde: number };

type ProefGesprek = { id: string; email: string; onderwerp: string; laatste_op: string; ongelezen: number; afgehandeld: boolean };
type ProefBericht = {
  id: string; gesprek_id: string; richting: "in" | "uit"; van: string; aan: string; onderwerp: string; datum: string; tekst: string; heeft_bijlage: boolean;
};
type ProefMail = { gesprekken: ProefGesprek[]; berichten: ProefBericht[]; opgehaald: boolean };

/** De beheerder in de proef. Inloggen gaat met een knop (logInAlsBeheer), niet met adres en wachtwoord:
 *  de proef staat op de samenwerkingspagina, waar geen e-mailadressen in de bestanden mogen. */
export const PROEF_BEHEERDER = "proef-judith";

const WORKSHOP = "proef-soort-workshop";
const EIGEN_PROJECT = "proef-soort-eigen-project";
const KIDS_STUDIO = "proef-soort-kids-studio";
const KLEDING = "proef-soort-kleding";
const CURSUS = "proef-cursus-kleding";

const BETAALTERMIJN_MIN = 15;
const AFZEGTERMIJN_UUR = 24;
const UUR_MS = 3600000;
const DAG_MS = 86400000;
/** De agenda en het rooster tonen tien weken vooruit, net als de echte database. */
const VOORUIT_MS = 70 * DAG_MS;

const uurNL = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", hour: "2-digit", hourCycle: "h23" });
const datumNL = new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "2-digit", month: "2-digit", year: "numeric" });
const jaarNL = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Amsterdam", year: "numeric" });

/** Nederlandse tijd naar UTC, ook in de zomertijd. */
function nl(jaar: number, maand: number, dag: number, uur: number, minuut = 0): string {
  let t = Date.UTC(jaar, maand - 1, dag, uur - 1, minuut);
  if (Number(uurNL.format(new Date(t))) !== uur) t -= UUR_MS;
  return new Date(t).toISOString();
}

function begin(): Staat {
  const nu = new Date().toISOString();
  const les = (id: string, lessoort_id: string, begint_op: string, max_deelnemers: number, cursus_id: string | null = null): Lesmoment => ({
    id, lessoort_id, begint_op, max_deelnemers, status: "gepland", cursus_id,
  });
  // Zelfde rooster als de proefgegevens van de lokale database: vanaf de week van 11 januari 2027 tot en met maart
  // elke woensdagmiddag Kids Studio en elke donderdagochtend werken aan je eigen project.
  const weeklessen: Lesmoment[] = [];
  for (let t = Date.UTC(2027, 0, 11); t <= Date.UTC(2027, 2, 31); t += DAG_MS) {
    const d = new Date(t);
    const [j, m, dag] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()];
    const sleutel = d.toISOString().slice(0, 10);
    if (d.getUTCDay() === 3) weeklessen.push(les(`proef-les-kids-${sleutel}`, KIDS_STUDIO, nl(j, m, dag, 14), 6));
    if (d.getUTCDay() === 4) weeklessen.push(les(`proef-les-eigen-${sleutel}`, EIGEN_PROJECT, nl(j, m, dag, 10), 8));
  }
  // De cursus: zes woensdagochtenden om de week.
  const cursuslessen = [[1, 13], [1, 27], [2, 10], [2, 24], [3, 10], [3, 24]].map(([m, dag]) =>
    les(`proef-les-cursus-2027-${m}-${dag}`, KLEDING, nl(2027, m, dag, 10), 8, CURSUS),
  );
  const kaart = (id: string, naam: string, doelgroep: Doelgroep, strippen: number, prijs_cent: number): Kaartsoort => ({
    id, naam, doelgroep, strippen, prijs_cent, geldig_maanden: 12,
  });
  return {
    gebruikers: [
      // Lege wachtwoorden: met deze twee accounts kun je niet via het formulier inloggen.
      { id: PROEF_BEHEERDER, email: "judith", wachtwoord: "", bevestigd: true, beheerder: true },
      { id: "proef-voorbeeldouder", email: "", wachtwoord: "", bevestigd: true, beheerder: false },
    ],
    profielen: [
      { id: "proef-voorbeeldouder", voornaam: "Sanne", achternaam: "Voorbeeld", telefoon: "06 12 34 56 78", straat_huisnummer: null, postcode: null, woonplaats: null },
    ],
    kinderen: [{ id: "proef-kind-fleur", ouder_id: "proef-voorbeeldouder", voornaam: "Fleur", aangemaakt_op: nu }],
    lessoorten: [
      { id: WORKSHOP, naam: "Proefworkshop kinderen", doelgroep: "kinderen", strip_geldig: false, prijs_cent: 0, duur_minuten: 60, max_deelnemers: 6 },
      { id: EIGEN_PROJECT, naam: "Werken aan je eigen project", doelgroep: "volwassenen", strip_geldig: true, prijs_cent: 3500, duur_minuten: 120, max_deelnemers: 8 },
      { id: KIDS_STUDIO, naam: "Kids Studio", doelgroep: "kinderen", strip_geldig: true, prijs_cent: 2750, duur_minuten: 90, max_deelnemers: 6 },
      { id: KLEDING, naam: "Kleding herstellen en (ver)maken", doelgroep: "volwassenen", strip_geldig: false, prijs_cent: 3500, duur_minuten: 120, max_deelnemers: 8 },
    ],
    lesmomenten: [
      // Woensdag 23 december 2026, 10.00 en 11.15 uur Nederlandse tijd.
      les("proef-les-1000", WORKSHOP, nl(2026, 12, 23, 10), 6),
      les("proef-les-1115", WORKSHOP, nl(2026, 12, 23, 11, 15), 6),
      ...weeklessen,
      ...cursuslessen,
    ],
    boekingen: [
      {
        id: "proef-boeking-fleur", lesmoment_id: "proef-les-1115", ouder_id: "proef-voorbeeldouder", kind_id: "proef-kind-fleur",
        klant_id: null, betaalwijze: "gratis", kaart_id: null, deelname_id: null, status: "geboekt", aangemaakt_op: nu,
      },
    ],
    klanten: [],
    kaartsoorten: [
      kaart("proef-kaart-5", "Strippenkaart 5 lessen", "volwassenen", 5, 15500),
      kaart("proef-kaart-8", "Strippenkaart 8 lessen", "volwassenen", 8, 23000),
      kaart("proef-kaart-12", "Strippenkaart 12 lessen", "volwassenen", 12, 32000),
      kaart("proef-kidskaart-5", "Kids strippenkaart 5 lessen", "kinderen", 5, 12500),
      kaart("proef-kidskaart-8", "Kids strippenkaart 8 lessen", "kinderen", 8, 18900),
      kaart("proef-kidskaart-12", "Kids strippenkaart 12 lessen", "kinderen", 12, 25900),
    ],
    kaarten: [],
    cursussen: [
      { id: CURSUS, naam: "Kleding herstellen en (ver)maken", prijs_cent: 18500, toelichting: "Inclusief basismateriaal voor reparatie, exclusief stof voor je kledingstuk." },
    ],
    betalingen: [],
    facturen: [],
    koppelingen: [],
    sessie: null,
  };
}

let staat: Staat = laad();

function laad(): Staat {
  try {
    const ruw = window.localStorage.getItem(SLEUTEL);
    if (ruw) {
      const oud = JSON.parse(ruw) as Staat;
      // Wat al is ingevuld blijft staan; alleen deze tekst is na het overleg van 15 december veranderd.
      for (const c of oud.cursussen) c.toelichting = c.toelichting.replace("stof en biasband voor", "stof voor");
      return oud;
    }
  } catch {
    /* privévenster of kapotte data: opnieuw beginnen */
  }
  return begin();
}

export function bewaar(): boolean {
  try {
    window.localStorage.setItem(SLEUTEL, JSON.stringify(staat));
    return true;
  } catch {
    return false; // zonder opslag werkt de proef tot de pagina wordt herladen
  }
}

export const db = () => staat;

export function opnieuwBeginnen() {
  try {
    window.localStorage.removeItem(SLEUTEL);
    window.localStorage.removeItem("nr-mijn-code"); // de onthouden link naar Mijn lessen hoort bij de gewiste proef
  } catch {
    /* niets */
  }
  staat = begin();
}

export const nieuwId = () => crypto.randomUUID();

// ---------------------------------------------------------------------------------------------
// Spelregels (zelfde codes en zinnen als de database)
// ---------------------------------------------------------------------------------------------
export class ProefFout extends Error {
  code: string;
  constructor(code: string, bericht: string) {
    super(bericht);
    this.code = code;
  }
}
const fout = (code: string, bericht: string): never => {
  throw new ProefFout(code, bericht);
};

const tijdVan = (iso: string) => new Date(iso).getTime();
const soort = (m: Lesmoment) => staat.lessoorten.find((s) => s.id === m.lessoort_id)!;
const bezet = (lesmoment: string) =>
  staat.boekingen.filter((b) => b.lesmoment_id === lesmoment && (b.status === "geboekt" || b.status === "wacht_op_betaling")).length;

function ouderVan(uid: string | null): Profiel {
  if (!uid) return fout("niet_ingelogd", "Log eerst in met je account.");
  const g = staat.gebruikers.find((x) => x.id === uid);
  if (!g) return fout("niet_ingelogd", "Log eerst in met je account.");
  if (!g.bevestigd) fout("account_niet_bevestigd", "Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.");
  const p = staat.profielen.find((x) => x.id === uid);
  if (!p) return fout("geen_ouderaccount", "Met dit account kun je geen kinderen aanmelden.");
  return p;
}

const isBeheerder = (uid: string | null) => !!staat.gebruikers.find((g) => g.id === uid && g.beheerder && g.bevestigd);

function boekGratisKinderen(uid: string | null, lesmoment: string, kinderen: string[]) {
  ouderVan(uid);
  const n = kinderen?.length ?? 0;
  if (n === 0) fout("geen_kind", "Kies minstens één kind.");
  if (new Set(kinderen).size !== n) fout("kind_dubbel", "Je hebt een kind twee keer gekozen.");
  if (kinderen.some((k) => !staat.kinderen.find((c) => c.id === k && c.ouder_id === uid))) {
    fout("kind_onbekend", "Je kunt alleen je eigen kinderen aanmelden.");
  }
  const m = staat.lesmomenten.find((x) => x.id === lesmoment) ?? fout("les_onbekend", "Deze les bestaat niet.");
  const s = soort(m);
  if (s.prijs_cent !== 0 || s.doelgroep !== "kinderen") fout("niet_gratis", "Deze les boek je via de agenda.");
  if (m.status !== "gepland") fout("les_afgezegd", "Deze les gaat niet door.");
  if (tijdVan(m.begint_op) <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
  const actief = staat.boekingen.filter((b) => b.lesmoment_id === m.id && b.status === "geboekt");
  if (actief.some((b) => b.kind_id && kinderen.includes(b.kind_id))) fout("al_geboekt", "Een van deze kinderen staat al bij deze les.");
  const max = 2;
  if (actief.filter((b) => b.ouder_id === uid).length + n > max) {
    fout("te_veel_kinderen", `Je kunt hooguit ${max} kinderen per les aanmelden. Wil je er meer aanmelden, neem dan contact op.`);
  }
  if (bezet(m.id) >= m.max_deelnemers) fout("les_vol", "Deze les is vol.");
  if (bezet(m.id) + n > m.max_deelnemers) fout("niet_genoeg_plek", "Er zijn niet genoeg plekken meer vrij voor iedereen die je wilt aanmelden.");
  const nu = new Date().toISOString();
  for (const k of kinderen) {
    staat.boekingen.push({
      id: nieuwId(), lesmoment_id: m.id, ouder_id: uid!, kind_id: k, klant_id: null, betaalwijze: "gratis", kaart_id: null, deelname_id: null,
      status: "geboekt", aangemaakt_op: nu,
    });
  }
  bewaar();
  return { geboekt: n };
}

function mijnKinderaanmeldingen(uid: string | null) {
  if (!uid) fout("niet_ingelogd", "Log eerst in met je account.");
  const grens = Date.now() - DAG_MS;
  return staat.boekingen
    .filter((b) => b.status === "geboekt" && b.kind_id)
    .map((b) => ({ b, c: staat.kinderen.find((c) => c.id === b.kind_id), m: staat.lesmomenten.find((m) => m.id === b.lesmoment_id)! }))
    .filter(({ c, m }) => c && c.ouder_id === uid && tijdVan(m.begint_op) > grens)
    .sort((x, y) => x.m.begint_op.localeCompare(y.m.begint_op) || x.c!.voornaam.localeCompare(y.c!.voornaam))
    .map(({ b, c, m }) => ({
      boeking_id: b.id, lesmoment_id: m.id, les: soort(m).naam, begint_op: m.begint_op, duur_minuten: soort(m).duur_minuten,
      kind: c!.voornaam, kind_id: c!.id, les_status: m.status,
    }));
}

function zegKinderaanmeldingAf(uid: string | null, boeking: string) {
  if (!uid) fout("niet_ingelogd", "Log eerst in met je account.");
  const b = staat.boekingen.find((x) => x.id === boeking && staat.kinderen.some((c) => c.id === x.kind_id && c.ouder_id === uid));
  if (!b) return fout("boeking_onbekend", "Deze aanmelding bestaat niet.");
  if (b.status !== "geboekt") fout("niet_af_te_zeggen", "Deze aanmelding kun je niet meer afzeggen.");
  const m = staat.lesmomenten.find((x) => x.id === b.lesmoment_id)!;
  if (tijdVan(m.begint_op) <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
  b.status = "afgezegd";
  bewaar();
  return null;
}

// ---------------------------------------------------------------------------------------------
// Betaalde lessen: klanten, betalingen, strippenkaarten en de cursus
// ---------------------------------------------------------------------------------------------
function klantVoor(voornaam: unknown, email: unknown): Klant {
  const naam = String(voornaam ?? "").trim();
  const adres = String(email ?? "").trim().toLowerCase();
  if (naam.length < 1 || naam.length > 60) fout("naam_ongeldig", "Vul je voornaam in.");
  if (adres.length < 5 || adres.length > 254 || !/^.+@.+\..+$/.test(adres)) fout("email_ongeldig", "Vul een geldig e-mailadres in.");
  // Zoals migratie 20261216000100: boeken kan alleen met een bevestigd account.
  if (!staat.gebruikers.some((g) => g.email === adres && g.bevestigd && staat.profielen.some((p) => p.id === g.id))) {
    fout("account_nodig", "Om te boeken heb je een account nodig. Log in of maak een account aan.");
  }
  let k = staat.klanten.find((x) => x.email === adres);
  if (!k) {
    k = { id: nieuwId(), voornaam: naam, email: adres, toegangscode: nieuwId() };
    staat.klanten.push(k);
  }
  return k;
}

const klantVanCode = (code: unknown): Klant =>
  staat.klanten.find((k) => k.toegangscode === code) ?? fout("onbekende_code", "Deze link klopt niet.");

const staatOpen = (p: Betaling) => p.status === "open" && tijdVan(p.verloopt_op) > Date.now();

function grensOpenBetalingen(k: Klant) {
  if (staat.betalingen.filter((p) => p.klant_id === k.id && staatOpen(p)).length >= 3) {
    fout("te_veel_open", "Je hebt al drie betalingen openstaan. Rond die eerst af of probeer het later opnieuw.");
  }
}

function lesmomentBoekbaar(id: unknown, klant: string): Lesmoment {
  const m = staat.lesmomenten.find((x) => x.id === id) ?? fout("les_onbekend", "Deze les bestaat niet.");
  if (m.status !== "gepland") fout("les_afgezegd", "Deze les gaat niet door.");
  if (tijdVan(m.begint_op) <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
  if (staat.boekingen.some((b) => b.lesmoment_id === m.id && b.klant_id === klant && (b.status === "geboekt" || b.status === "wacht_op_betaling"))) {
    fout("al_geboekt", "Je hebt deze les al geboekt.");
  }
  if (bezet(m.id) >= m.max_deelnemers) fout("les_vol", "Deze les is vol.");
  return m;
}

function nieuweBetaling(k: Klant, velden: Pick<Betaling, "soort" | "bedrag_cent"> & Partial<Betaling>): Betaling {
  const p: Betaling = {
    id: nieuwId(), klant_id: k.id, status: "open", verloopt_op: new Date(Date.now() + BETAALTERMIJN_MIN * 60000).toISOString(),
    boeking_id: null, kaart_id: null, cursus_id: null, ...velden,
  };
  staat.betalingen.push(p);
  return p;
}

const nieuweBoeking = (m: Lesmoment, k: Klant, velden: Pick<Boeking, "betaalwijze" | "status"> & Partial<Boeking>): Boeking => {
  const b: Boeking = {
    id: nieuwId(), lesmoment_id: m.id, ouder_id: null, kind_id: null, klant_id: k.id, kaart_id: null, deelname_id: null,
    aangemaakt_op: new Date().toISOString(), ...velden,
  };
  staat.boekingen.push(b);
  return b;
};

function boekLosseLes(lesmoment: unknown, voornaam: unknown, email: unknown, code: unknown) {
  const gekozen = staat.lesmomenten.find((x) => x.id === lesmoment);
  if (gekozen && soort(gekozen).prijs_cent === 0) fout("alleen_met_account", "Voor deze gratis les meld je je kind aan met je account.");
  const k = klantVoor(voornaam, email);
  grensOpenBetalingen(k);
  const m = lesmomentBoekbaar(lesmoment, k.id);
  const c = kortingscodeVoor(code, soort(m).prijs_cent);
  const a = eigenActie("losse_les", soort(m).prijs_cent);
  if (c && a && a.korting >= c.korting_cent) {
    fout("code_niet_nodig", "Op deze les geldt al een actie met minstens zoveel korting. Laat de code leeg en bewaar hem voor een andere les.");
  }
  const korting = c?.korting_cent ?? a?.korting ?? 0;
  const b = nieuweBoeking(m, k, { betaalwijze: "los", status: "wacht_op_betaling" });
  const p = nieuweBetaling(k, {
    soort: "losse_les", bedrag_cent: soort(m).prijs_cent - korting, boeking_id: b.id,
    korting: c ? "tweede_les" : a ? "eigen_actie" : null, korting_cent: korting, kortingscode_id: c?.id ?? null, actie_id: c ? null : (a?.id ?? null),
  });
  if (c) c.gebruikt_door_betaling_id = p.id;
  bewaar();
  return { betaling_id: p.id };
}

function koopStrippenkaart(kaartsoort: unknown, voornaam: unknown, email: unknown) {
  const k = klantVoor(voornaam, email);
  grensOpenBetalingen(k);
  const ks = staat.kaartsoorten.find((x) => x.id === kaartsoort && (!x.alleen_bij_actie || actie("kaart_drie")))
    ?? fout("kaart_onbekend", "Deze strippenkaart bestaat niet.");
  const a = ks.alleen_bij_actie ? undefined : actie("strip_procent");
  const opening = a && !stripKortingGebruikt(k) ? Math.round((ks.prijs_cent * a.procent!) / 100) : 0;
  const eigen = ks.alleen_bij_actie ? null : eigenActie("strippenkaart", ks.prijs_cent);
  const eigenWint = !!eigen && eigen.korting > opening;
  const korting = eigenWint ? eigen.korting : opening;
  const nu = new Date().toISOString();
  const kaart: Kaart = { id: nieuwId(), klant_id: k.id, kaartsoort_id: ks.id, strippen_totaal: ks.strippen, saldo: ks.strippen, status: "wacht_op_betaling", gekocht_op: nu, geldig_tot: nu };
  staat.kaarten.push(kaart);
  const p = nieuweBetaling(k, {
    soort: "strippenkaart", bedrag_cent: ks.prijs_cent - korting, kaart_id: kaart.id,
    korting: eigenWint ? "eigen_actie" : korting ? "strip_procent" : null, korting_cent: korting, actie_id: eigenWint ? eigen.id : null,
  });
  bewaar();
  return { betaling_id: p.id };
}

const cursusLessen = (cursus: string) =>
  staat.lesmomenten.filter((m) => m.cursus_id === cursus && m.status === "gepland").sort((a, b) => a.begint_op.localeCompare(b.begint_op));

function boekCursus(cursus: unknown, voornaam: unknown, email: unknown) {
  const k = klantVoor(voornaam, email);
  grensOpenBetalingen(k);
  const c = staat.cursussen.find((x) => x.id === cursus) ?? fout("cursus_onbekend", "Deze cursus bestaat niet.");
  const lessen = cursusLessen(c.id);
  if (lessen.length === 0) fout("cursus_onbekend", "Deze cursus heeft nog geen lessen.");
  if (tijdVan(lessen[0].begint_op) <= Date.now()) fout("cursus_gestart", "Deze cursus is al begonnen.");
  if (staat.boekingen.some((b) => b.klant_id === k.id && b.betaalwijze === "cursus" && lessen.some((m) => m.id === b.lesmoment_id)
      && (b.status === "geboekt" || b.status === "wacht_op_betaling"))) {
    fout("al_geboekt", "Je hebt deze cursus al geboekt.");
  }
  if (lessen.some((m) => bezet(m.id) >= m.max_deelnemers)) fout("cursus_vol", "Deze cursus is vol.");
  const a = eigenActie("cursus", c.prijs_cent);
  const p = nieuweBetaling(k, {
    soort: "cursus", bedrag_cent: c.prijs_cent - (a?.korting ?? 0), cursus_id: c.id,
    korting: a ? "eigen_actie" : null, korting_cent: a?.korting ?? 0, actie_id: a?.id ?? null,
  });
  for (const m of lessen) nieuweBoeking(m, k, { betaalwijze: "cursus", status: "wacht_op_betaling", deelname_id: p.id });
  bewaar();
  return { betaling_id: p.id };
}

/** De eerste les van een betaling: de losse les zelf, of de eerste les van de cursus. */
function lesVanBetaling(p: Betaling): { naam: string; begint_op: string | null; aantal: number | null } {
  if (p.soort === "strippenkaart") {
    const kaart = staat.kaarten.find((x) => x.id === p.kaart_id);
    return { naam: staat.kaartsoorten.find((x) => x.id === kaart?.kaartsoort_id)?.naam ?? "Strippenkaart", begint_op: null, aantal: null };
  }
  if (p.soort === "cursus") {
    const momenten = staat.boekingen
      .filter((b) => b.deelname_id === p.id)
      .map((b) => staat.lesmomenten.find((m) => m.id === b.lesmoment_id)!.begint_op)
      .sort();
    return { naam: staat.cursussen.find((x) => x.id === p.cursus_id)?.naam ?? "Cursus", begint_op: momenten[0] ?? null, aantal: momenten.length };
  }
  const b = staat.boekingen.find((x) => x.id === p.boeking_id);
  const m = staat.lesmomenten.find((x) => x.id === b?.lesmoment_id);
  return { naam: m ? soort(m).naam : "Les", begint_op: m?.begint_op ?? null, aantal: null };
}

function betalingBekijken(id: unknown) {
  const p = staat.betalingen.find((x) => x.id === id) ?? fout("betaling_onbekend", "Deze betaling bestaat niet.");
  const les = lesVanBetaling(p);
  const nieuweCode = p.status === "betaald" ? codes().find((c) => c.bron_betaling_id === p.id) : undefined;
  return {
    id: p.id, soort: p.soort, bedrag_cent: p.bedrag_cent, status: p.status, verloopt_op: p.verloopt_op, checkout_url: null,
    korting: p.korting ?? null, korting_cent: p.korting_cent ?? 0,
    kortingscode: nieuweCode ? { code: nieuweCode.code, korting_cent: nieuweCode.korting_cent, geldig_tot: nieuweCode.geldig_tot } : null,
    omschrijving: p.korting ? `${les.naam} (${actieNaam(p)} ${euroTekst(p.korting_cent ?? 0)} euro)` : les.naam,
    les_begint_op: les.begint_op, aantal_lessen: les.aantal, proefmodus: true,
    // In de proef komt er geen mail: na een geslaagde betaling staat de link naar Mijn lessen op het scherm.
    toegangscode: p.status === "betaald" ? staat.klanten.find((k) => k.id === p.klant_id)!.toegangscode : null,
  };
}

/** Zoals privaat.maak_factuur: een doorlopend nummer per jaar. De gegevens van de verkoper zijn nog niet ingevuld,
 *  dus het stuk heet in de proef "Betaalbewijs", net als op de echte site tot Judith ze heeft aangeleverd. */
function maakFactuur(p: Betaling) {
  if (p.bedrag_cent <= 0 || staat.facturen.some((f) => f.betaling_id === p.id)) return;
  const nu = new Date();
  const jaar = Number(jaarNL.format(nu));
  const volgnummer = Math.max(0, ...staat.facturen.filter((f) => f.jaar === jaar).map((f) => f.volgnummer)) + 1;
  const les = lesVanBetaling(p);
  const lesdag = les.begint_op ? datumNL.format(new Date(les.begint_op)) : "?";
  const omschrijving =
    p.soort === "losse_les" && les.begint_op ? `${les.naam}, les op ${lesdag}`
    : p.soort === "cursus" ? `Cursus ${les.naam} (${les.aantal ?? "?"} lessen vanaf ${lesdag})`
    : les.naam;
  const [dag, maand, j] = datumNL.format(nu).split("-");
  staat.facturen.push({
    nummer: `${jaar}-${String(volgnummer).padStart(4, "0")}`, jaar, volgnummer, betaling_id: p.id, klant_id: p.klant_id,
    datum: `${j}-${maand}-${dag}`, naam: staat.klanten.find((k) => k.id === p.klant_id)!.voornaam, omschrijving, bedrag_cent: p.bedrag_cent,
  });
}

function verwerkBetaling(p: Betaling, uitkomst: BetaalStatus): BetaalStatus {
  if (p.status !== "open") return p.status; // al afgehandeld: niets doen
  const gelukt = uitkomst === "betaald";
  if (p.soort === "losse_les") {
    const b = staat.boekingen.find((x) => x.id === p.boeking_id);
    if (b) b.status = gelukt ? "geboekt" : "vervallen";
  } else if (p.soort === "cursus") {
    for (const b of staat.boekingen.filter((x) => x.deelname_id === p.id)) b.status = gelukt ? "geboekt" : "vervallen";
  } else {
    const kaart = staat.kaarten.find((x) => x.id === p.kaart_id);
    if (kaart) {
      const tot = new Date();
      tot.setMonth(tot.getMonth() + (staat.kaartsoorten.find((x) => x.id === kaart.kaartsoort_id)?.geldig_maanden ?? 12));
      Object.assign(kaart, gelukt ? { status: "actief", gekocht_op: new Date().toISOString(), geldig_tot: tot.toISOString() } : { status: "vervallen" });
    }
  }
  p.status = uitkomst;
  if (gelukt) maakFactuur(p);
  kortingNaBetaling(p);
  return uitkomst;
}

// ---- Openingsacties (zoals migratie 20261210000100) ----
// In de proef staan de acties aan, zodat Judith ze kan zien. In de echte database staan ze uit tot zij ze aanzet.
function proefActies(): Actie[] {
  if (!staat.acties) {
    staat.acties = [
      { id: "kaart_drie", aan: true, tot: null, procent: null, korting_cent: null, code_geldig_dagen: null },
      { id: "strip_procent", aan: true, tot: null, procent: 15, korting_cent: null, code_geldig_dagen: null },
      { id: "tweede_les", aan: true, tot: null, procent: null, korting_cent: 1500, code_geldig_dagen: 90 },
    ];
    staat.kortingscodes = [];
    if (!staat.kaartsoorten.some((k) => k.alleen_bij_actie)) {
      staat.kaartsoorten.push(
        { id: "proef-actiekaart-3", naam: "Strippenkaart 3 lessen", doelgroep: "volwassenen", strippen: 3, prijs_cent: 9900, geldig_maanden: 12, alleen_bij_actie: true },
        { id: "proef-kidsactiekaart-3", naam: "Kids strippenkaart 3 lessen", doelgroep: "kinderen", strippen: 3, prijs_cent: 7900, geldig_maanden: 12, alleen_bij_actie: true },
      );
    }
  }
  return staat.acties;
}
const codes = () => {
  proefActies();
  return staat.kortingscodes!;
};
const vandaagNL = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam" }).format(new Date());
/** De actie als hij nu loopt, anders undefined. */
const actie = (id: ActieId) => proefActies().find((a) => a.id === id && a.aan && (!a.tot || a.tot >= vandaagNL()));

// ---- Eigen acties (zoals migratie 20261215000100) ----
const eigenActies = () => (staat.eigenActies ??= []);
const eigenLopend = () => eigenActies().filter((a) => a.aan && a.tot >= vandaagNL());

/** De lopende eigen actie met de meeste korting op dit bedrag. Er blijft altijd iets te betalen over. */
function eigenActie(doel: EigenActie["geldt_voor"], prijs: number): { id: string; korting: number } | null {
  return eigenLopend()
    .filter((a) => a.geldt_voor === doel)
    .map((a) => ({ id: a.id, korting: a.korting_cent ?? Math.round((prijs * (a.procent ?? 0)) / 100), op: a.aangemaakt_op }))
    .filter((a) => a.korting > 0 && a.korting < prijs)
    .sort((x, y) => y.korting - x.korting || x.op.localeCompare(y.op))[0] ?? null;
}
const actieNaam = (p: Betaling) => {
  const a = p.actie_id ? eigenActies().find((x) => x.id === p.actie_id) : undefined;
  return a ? `${a.naam}, korting` : "openingskorting";
};

function nieuweCode(): string {
  const tekens = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const b = crypto.getRandomValues(new Uint8Array(8));
    const code = Array.from(b, (x) => tekens[x % 32]).join("");
    if (!codes().some((c) => c.code === code)) return code;
  }
}

function kortingNaBetaling(p: Betaling) {
  if (p.status === "betaald") {
    const a = actie("tweede_les");
    if (p.soort === "losse_les" && p.korting !== "tweede_les" && p.bedrag_cent > 0 && a && !codes().some((c) => c.bron_betaling_id === p.id)) {
      codes().push({
        id: nieuwId(), code: nieuweCode(), bron_betaling_id: p.id, korting_cent: a.korting_cent!, gebruikt_door_betaling_id: null,
        geldig_tot: new Date(Date.now() + a.code_geldig_dagen! * DAG_MS).toISOString(), aangemaakt_op: new Date().toISOString(),
      });
    }
  } else if (p.kortingscode_id) {
    const c = codes().find((x) => x.id === p.kortingscode_id && x.gebruikt_door_betaling_id === p.id);
    if (c) c.gebruikt_door_betaling_id = null;
  }
}

function kortingscodeVoor(invoer: unknown, prijs: number): Kortingscode | null {
  const code = String(invoer ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (!code) return null;
  const c = codes().find((x) => x.code === code) ?? fout("code_onbekend", "Deze kortingscode kennen we niet. Kijk of je hem goed hebt overgenomen.");
  if (tijdVan(c.geldig_tot) <= Date.now()) fout("code_verlopen", "Deze kortingscode is verlopen.");
  if (c.gebruikt_door_betaling_id) fout("code_gebruikt", "Deze kortingscode is al gebruikt.");
  if (prijs <= c.korting_cent) fout("code_niet_bruikbaar", "Deze kortingscode geldt niet voor deze les.");
  return c;
}

const stripKortingGebruikt = (k: Klant) =>
  staat.betalingen.some((p) => p.klant_id === k.id && p.korting === "strip_procent"
    && (p.status === "betaald" || p.status === "betaald_na_verlopen" || (p.status === "open" && tijdVan(p.verloopt_op) > Date.now())));

const euroTekst = (cent: number) => (cent / 100).toFixed(2).replace(".", ",");

/** Betalingen waarvan de termijn voorbij is, verlopen en geven hun plek vrij. De database doet dat met een taak. */
function ruimVerlopenOp() {
  let gewijzigd = false;
  for (const p of staat.betalingen) {
    if (p.status === "open" && tijdVan(p.verloopt_op) <= Date.now()) {
      verwerkBetaling(p, "verlopen");
      gewijzigd = true;
    }
  }
  if (gewijzigd) bewaar();
}

function proefBetalingAfronden(id: unknown, uitkomst: unknown) {
  if (!["betaald", "mislukt", "afgebroken"].includes(String(uitkomst))) fout("uitkomst_ongeldig", "Onbekende uitkomst.");
  const p = staat.betalingen.find((x) => x.id === id) ?? fout("betaling_onbekend", "Deze betaling bestaat niet.");
  const status = verwerkBetaling(p, uitkomst as BetaalStatus);
  bewaar();
  return { status };
}

function mijnOverzicht(code: unknown) {
  const k = klantVanCode(code);
  const nu = Date.now();
  return {
    voornaam: k.voornaam,
    afzegtermijn_uren: AFZEGTERMIJN_UUR,
    kaarten: staat.kaarten
      .filter((c) => c.klant_id === k.id && c.status === "actief")
      .sort((a, b) => a.geldig_tot.localeCompare(b.geldig_tot))
      .map((c) => {
        const ks = staat.kaartsoorten.find((x) => x.id === c.kaartsoort_id)!;
        return {
          id: c.id, naam: ks.naam, doelgroep: ks.doelgroep, strippen_totaal: c.strippen_totaal, saldo: c.saldo, gekocht_op: c.gekocht_op,
          geldig_tot: c.geldig_tot, verlopen: tijdVan(c.geldig_tot) < nu,
        };
      }),
    boekingen: staat.boekingen
      .filter((b) => b.klant_id === k.id && !["wacht_op_betaling", "vervallen"].includes(b.status))
      .map((b) => ({ b, m: staat.lesmomenten.find((m) => m.id === b.lesmoment_id)! }))
      .sort((x, y) => x.m.begint_op.localeCompare(y.m.begint_op))
      .map(({ b, m }) => {
        const s = soort(m);
        const grens = tijdVan(m.begint_op) - AFZEGTERMIJN_UUR * UUR_MS;
        const vrij = b.betaalwijze !== "cursus" && b.status === "geboekt";
        return {
          id: b.id, lesmoment_id: m.id, les: s.naam, doelgroep: s.doelgroep, prijs_cent: s.prijs_cent, begint_op: m.begint_op,
          duur_minuten: s.duur_minuten, status: b.status, betaalwijze: b.betaalwijze, kosteloos_tot: new Date(grens).toISOString(),
          kan_kosteloos: vrij && nu <= grens, kan_afzeggen: vrij && tijdVan(m.begint_op) > nu,
        };
      }),
  };
}

/** Boekt met een strip van de kaart die het eerst verloopt. De kaart moet op de lesdag nog geldig zijn. */
function boekStrip(k: Klant, lesmoment: unknown): Boeking {
  const m = lesmomentBoekbaar(lesmoment, k.id);
  const s = soort(m);
  if (!s.strip_geldig) fout("strip_niet_geldig", "Voor deze les kun je geen strip gebruiken.");
  const metSaldo = staat.kaarten
    .filter((c) => c.klant_id === k.id && c.status === "actief" && c.saldo > 0)
    .map((c) => ({ c, doelgroep: staat.kaartsoorten.find((x) => x.id === c.kaartsoort_id)!.doelgroep, opTijd: c.geldig_tot >= m.begint_op }));
  const kaart = metSaldo
    .filter((x) => x.doelgroep === s.doelgroep && x.opTijd)
    .sort((a, b) => a.c.geldig_tot.localeCompare(b.c.geldig_tot) || a.c.gekocht_op.localeCompare(b.c.gekocht_op))[0]?.c;
  if (!kaart) {
    if (metSaldo.some((x) => x.doelgroep === s.doelgroep && !x.opTijd)) {
      fout("kaart_verlopen_op_lesdag", "Je strippenkaart is op de dag van deze les niet meer geldig.");
    }
    if (metSaldo.some((x) => x.doelgroep !== s.doelgroep && x.opTijd)) fout("strip_niet_geldig", "Je strippenkaart geldt niet voor deze les.");
    return fout("geen_strippen", "Je hebt geen strippen meer.");
  }
  kaart.saldo -= 1;
  return nieuweBoeking(m, k, { betaalwijze: "strip", status: "geboekt", kaart_id: kaart.id });
}

/** Zegt een boeking af. Op tijd: de strip komt terug. Te laat: de strip of het lesgeld is weg. */
function zegAf(k: Klant, boeking: unknown): boolean {
  const b = staat.boekingen.find((x) => x.id === boeking && x.klant_id === k.id) ?? fout("boeking_onbekend", "Deze boeking bestaat niet.");
  if (b.betaalwijze === "cursus") fout("cursusles_vast", "Een les uit een cursus kun je niet zelf afzeggen of verzetten.");
  if (b.status !== "geboekt") fout("niet_af_te_zeggen", "Deze boeking kun je niet meer afzeggen.");
  const m = staat.lesmomenten.find((x) => x.id === b.lesmoment_id)!;
  if (tijdVan(m.begint_op) <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
  const opTijd = Date.now() <= tijdVan(m.begint_op) - AFZEGTERMIJN_UUR * UUR_MS;
  b.status = opTijd ? "afgezegd" : "te_laat_afgezegd";
  const kaart = staat.kaarten.find((x) => x.id === b.kaart_id);
  if (opTijd && b.betaalwijze === "strip" && kaart) kaart.saldo += 1;
  return opTijd;
}

/** Afzeggen en opnieuw boeken in één keer: lukt het boeken niet, dan blijft de oude boeking staan. */
function verzetBoeking(code: unknown, boeking: unknown, nieuw: unknown) {
  const k = klantVanCode(code);
  const voor = JSON.stringify(staat);
  try {
    const b = staat.boekingen.find((x) => x.id === boeking && x.klant_id === k.id) ?? fout("boeking_onbekend", "Deze boeking bestaat niet.");
    if (b.lesmoment_id === nieuw) fout("zelfde_les", "Kies een andere les.");
    if (!zegAf(k, b.id)) fout("te_laat_om_te_verzetten", "Verzetten kan tot 24 uur voor de les.");
    let nieuwe: Boeking;
    if (b.betaalwijze === "strip") nieuwe = boekStrip(k, nieuw);
    else {
      const m = lesmomentBoekbaar(nieuw, k.id);
      const oud = soort(staat.lesmomenten.find((x) => x.id === b.lesmoment_id)!);
      if (soort(m).prijs_cent !== oud.prijs_cent || soort(m).doelgroep !== oud.doelgroep) {
        fout("andere_prijs", "Verzetten kan alleen naar een les met dezelfde prijs.");
      }
      nieuwe = nieuweBoeking(m, k, { betaalwijze: "los", status: "geboekt" });
      const p = staat.betalingen.find((x) => x.boeking_id === b.id && x.status === "betaald");
      if (p) p.boeking_id = nieuwe.id;
    }
    bewaar();
    return { boeking_id: nieuwe.id };
  } catch (e) {
    staat = JSON.parse(voor) as Staat;
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------
// Het account en de klant: koppelen, overzicht en facturen (migratie 20261206000100)
// ---------------------------------------------------------------------------------------------
function accountEmail(uid: string | null): string {
  const g = staat.gebruikers.find((x) => x.id === uid);
  if (!uid || !g) return fout("niet_ingelogd", "Log eerst in met je account.");
  if (!g.bevestigd) fout("account_niet_bevestigd", "Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.");
  return g.email.toLowerCase();
}

/** Gekoppeld, en het adres klopt nog steeds. */
function klantBijAccount(uid: string | null): Klant | null {
  const email = accountEmail(uid);
  const koppeling = staat.koppelingen.find((x) => x.account_id === uid);
  return staat.klanten.find((k) => k.id === koppeling?.klant_id && k.email === email) ?? null;
}

function koppelAccount(uid: string | null, code: unknown) {
  const email = accountEmail(uid);
  const k = staat.klanten.find((x) => x.toegangscode === code && x.email === email)
    ?? fout("niet_te_koppelen", "Deze link hoort niet bij het e-mailadres van je account.");
  staat.koppelingen = [...staat.koppelingen.filter((x) => x.account_id !== uid), { account_id: uid!, klant_id: k.id }];
  bewaar();
  return { gekoppeld: true };
}

function mijnAccountOverzicht(uid: string | null) {
  const k = klantBijAccount(uid);
  if (!k) return { klant: false, te_koppelen: staat.klanten.some((x) => x.email === accountEmail(uid)) };
  return { ...mijnOverzicht(k.toegangscode), klant: true, toegangscode: k.toegangscode };
}

function mijnFacturen(uid: string | null) {
  const k = klantBijAccount(uid);
  if (!k) return [];
  return staat.facturen
    .filter((f) => f.klant_id === k.id)
    .sort((a, b) => b.jaar - a.jaar || b.volgnummer - a.volgnummer)
    .map((f) => ({
      nummer: f.nummer, datum: f.datum, naam: f.naam, omschrijving: f.omschrijving, bedrag_cent: f.bedrag_cent,
      btw_regeling: "onbekend", btw_percentage: null, btw_cent: null,
      verkoper: { handelsnaam: "Naald&Raad", straat_huisnummer: null, postcode: null, plaats: null, kvk: null, btw_id: null },
      betaling_status: staat.betalingen.find((p) => p.id === f.betaling_id)?.status ?? "betaald",
    }));
}

// ---------------------------------------------------------------------------------------------
// Agenda en beheer
// ---------------------------------------------------------------------------------------------
function aanbod() {
  const nu = Date.now();
  const agendaLes = (m: Lesmoment) => {
    const s = soort(m);
    return {
      id: m.id, begint_op: m.begint_op, les: s.naam, doelgroep: s.doelgroep, strip_geldig: s.strip_geldig, prijs_cent: s.prijs_cent,
      duur_minuten: s.duur_minuten, status: m.status, vrij: Math.max(m.max_deelnemers - bezet(m.id), 0), plekken: m.max_deelnemers,
    };
  };
  return {
    // Proefmodus aan: de site toont het nagebootste betaalscherm in plaats van Mollie.
    proefmodus: true,
    afzegtermijn_uren: AFZEGTERMIJN_UUR,
    max_kinderen_per_les: 2,
    acties: {
      kaart_drie: actie("kaart_drie") ? { tot: actie("kaart_drie")!.tot } : null,
      strip_procent: actie("strip_procent") ? { tot: actie("strip_procent")!.tot, procent: actie("strip_procent")!.procent } : null,
      tweede_les: actie("tweede_les") ? { tot: actie("tweede_les")!.tot, korting_cent: actie("tweede_les")!.korting_cent } : null,
      eigen: eigenLopend()
        .sort((a, b) => a.tot.localeCompare(b.tot) || a.naam.localeCompare(b.naam))
        .map(({ id, naam, geldt_voor, procent, korting_cent, tot }) => ({ id, naam, geldt_voor, procent, korting_cent, tot })),
    },
    kaarten: [...staat.kaartsoorten]
      .filter((k) => !k.alleen_bij_actie || actie("kaart_drie"))
      .sort((a, b) => b.doelgroep.localeCompare(a.doelgroep) || a.strippen - b.strippen)
      .map(({ alleen_bij_actie, ...k }) => ({ ...k, actie: !!alleen_bij_actie })),
    cursussen: staat.cursussen
      .map((c) => ({ c, lessen: cursusLessen(c.id) }))
      .filter(({ lessen }) => lessen.length > 0 && tijdVan(lessen[0].begint_op) > nu)
      .sort((a, b) => a.lessen[0].begint_op.localeCompare(b.lessen[0].begint_op))
      .map(({ c, lessen }) => ({
        id: c.id, naam: c.naam, prijs_cent: c.prijs_cent, toelichting: c.toelichting,
        duur_minuten: Math.max(...lessen.map((m) => soort(m).duur_minuten)), lessen: lessen.map((m) => m.begint_op),
        vrij: Math.max(Math.min(...lessen.map((m) => m.max_deelnemers - bezet(m.id))), 0), plekken: Math.min(...lessen.map((m) => m.max_deelnemers)),
      })),
    agenda: staat.lesmomenten
      .filter((m) => !m.cursus_id && tijdVan(m.begint_op) > nu && tijdVan(m.begint_op) < nu + VOORUIT_MS)
      .sort((a, b) => a.begint_op.localeCompare(b.begint_op))
      .map(agendaLes),
  };
}

function rooster(uid: string | null) {
  if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor beheerders.");
  const nu = Date.now();
  return staat.lesmomenten
    .filter((m) => tijdVan(m.begint_op) > nu - 2 * DAG_MS && tijdVan(m.begint_op) < nu + VOORUIT_MS)
    .sort((a, b) => a.begint_op.localeCompare(b.begint_op))
    .map((m) => ({
      id: m.id, les: soort(m).naam, begint_op: m.begint_op, status: m.status, plekken: m.max_deelnemers, bezet: bezet(m.id),
      deelnemers: staat.boekingen
        .filter((b) => b.lesmoment_id === m.id && ["geboekt", "te_laat_afgezegd", "niet_gekomen"].includes(b.status))
        .sort((a, b) => a.aangemaakt_op.localeCompare(b.aangemaakt_op))
        .map((b) => {
          const klant = staat.klanten.find((x) => x.id === b.klant_id);
          if (klant) return { boeking_id: b.id, voornaam: klant.voornaam, email: klant.email, status: b.status, betaalwijze: b.betaalwijze, ouder: null, telefoon: null };
          const c = staat.kinderen.find((x) => x.id === b.kind_id);
          const p = staat.profielen.find((x) => x.id === b.ouder_id);
          const g = staat.gebruikers.find((x) => x.id === b.ouder_id);
          return {
            boeking_id: b.id, voornaam: c?.voornaam ?? p?.voornaam ?? "", email: g?.email ?? "", status: b.status, betaalwijze: "gratis",
            ouder: p ? `${p.voornaam} ${p.achternaam}` : null, telefoon: p?.telefoon ?? null,
          };
        }),
    }));
}

/** Judith plant een les met twee of minder aanmeldingen opnieuw in; de deelnemers verhuizen mee. */
function lesVerplaatsen(uid: string | null, lesmoment: unknown, nieuw: unknown) {
  if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor beheerders.");
  const m = staat.lesmomenten.find((x) => x.id === lesmoment && x.status === "gepland") ?? fout("les_onbekend", "Deze les bestaat niet of gaat niet door.");
  const begint = new Date(String(nieuw));
  if (Number.isNaN(begint.getTime()) || begint.getTime() <= Date.now()) fout("les_voorbij", "Kies een nieuw moment in de toekomst.");
  const n = bezet(m.id);
  if (n > 2) fout("te_veel_aanmeldingen", "Een les met meer dan twee aanmeldingen gaat door en kan niet verplaatst worden.");
  if (staat.lesmomenten.some((x) => x.lessoort_id === m.lessoort_id && tijdVan(x.begint_op) === begint.getTime())) {
    fout("moment_bezet", "Op dat moment staat deze les al in het rooster.");
  }
  m.begint_op = begint.toISOString();
  bewaar();
  return n;
}

/** Alle databasefuncties die de site aanroept. Onbekende functies geven een nette melding. */
export function rpc(naam: string, args: Record<string, unknown>, uid: string | null): unknown {
  ruimVerlopenOp();
  switch (naam) {
    case "boek_aanbod":
      return aanbod();
    case "boek_gratis_kinderen":
      return boekGratisKinderen(uid, args.p_lesmoment as string, args.p_kinderen as string[]);
    case "mijn_kinderaanmeldingen":
      return mijnKinderaanmeldingen(uid);
    case "zeg_kinderaanmelding_af":
      return zegKinderaanmeldingAf(uid, args.p_boeking as string);
    case "boek_losse_les":
      return boekLosseLes(args.p_lesmoment, args.p_voornaam, args.p_email, args.p_code);
    case "koop_strippenkaart":
      return koopStrippenkaart(args.p_kaartsoort, args.p_voornaam, args.p_email);
    case "boek_cursus":
      return boekCursus(args.p_cursus, args.p_voornaam, args.p_email);
    case "betaling_bekijken":
      return betalingBekijken(args.p_betaling);
    case "proef_betaling_afronden":
      return proefBetalingAfronden(args.p_betaling, args.p_uitkomst);
    case "mijn_overzicht":
      return mijnOverzicht(args.p_code);
    case "boek_met_strip": {
      const b = boekStrip(klantVanCode(args.p_code), args.p_lesmoment);
      bewaar();
      return { boeking_id: b.id };
    }
    case "zeg_boeking_af": {
      const op_tijd = zegAf(klantVanCode(args.p_code), args.p_boeking);
      bewaar();
      return { op_tijd };
    }
    case "verzet_boeking":
      return verzetBoeking(args.p_code, args.p_boeking, args.p_nieuw_lesmoment);
    case "koppel_account":
      return koppelAccount(uid, args.p_code);
    case "mijn_account_overzicht":
      return mijnAccountOverzicht(uid);
    case "mijn_facturen":
      return mijnFacturen(uid);
    case "beheer_rooster":
      return rooster(uid);
    case "ben_ik_beheerder":
      return isBeheerder(uid);
    case "beheer_les_verplaatsen":
      return lesVerplaatsen(uid, args.p_lesmoment, args.p_nieuw_begint_op);
    case "beheer_niet_gekomen": {
      if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor beheerders.");
      const b = staat.boekingen.find((x) => x.id === args.p_boeking);
      if (b) b.status = "niet_gekomen";
      bewaar();
      return null;
    }
    case "beheer_mail_markeer":
      return mailMarkeer(uid, args.p_gesprek, args.p_gelezen, args.p_afgehandeld);
    case "beheer_cursussen":
      return beheerCursussen(uid);
    case "beheer_cursus_opslaan":
      return cursusOpslaan(uid, args);
    case "beheer_mail_afzenders":
      alleenBeheer(uid);
      return [...new Set(proefMail().gesprekken.map((g) => g.email))].map((email) => afzender(email));
    case "beheer_accounts":
      return beheerAccounts(uid);
    case "beheer_klantkaart":
      return klantkaart(uid, args.p_email);
    case "wissel_lesblokken":
      return wisselVolgorde(uid, lesblokken(), args.a, args.b);
    case "wissel_sitefotos":
      return wisselVolgorde(uid, sitefotos(), args.a, args.b);
    default:
      return fout("niet_in_proef", "Dit kan niet in de proefversie.");
  }
}

// ---------------------------------------------------------------------------------------------
// Cursussen aanpassen, afzenders en de klantkaart (zoals migratie 20261215000100)
// ---------------------------------------------------------------------------------------------
function beheerCursussen(uid: string | null) {
  alleenBeheer(uid);
  return staat.cursussen.map((c) => {
    const lessen = cursusLessen(c.id);
    return {
      id: c.id, naam: c.naam, prijs_cent: c.prijs_cent, toelichting: c.toelichting, zichtbaar: true,
      plekken: lessen.length ? Math.min(...lessen.map((m) => m.max_deelnemers)) : null,
      bezet: Math.max(0, ...lessen.map((m) => bezet(m.id))), lessen: lessen.map((m) => m.begint_op),
    };
  });
}

function cursusOpslaan(uid: string | null, args: Rij) {
  alleenBeheer(uid);
  const c = staat.cursussen.find((x) => x.id === args.p_cursus) ?? fout("cursus_onbekend", "Deze cursus bestaat niet.");
  const naam = String(args.p_naam ?? "").trim();
  const prijs = Number(args.p_prijs_cent);
  const plekken = Number(args.p_plekken);
  if (naam.length < 1 || naam.length > 60) fout("naam_ongeldig", "Geef de cursus een naam van hooguit 60 tekens.");
  if (!(prijs >= 100 && prijs <= 1000000)) fout("prijs_ongeldig", "Vul een prijs in van minstens 1 euro.");
  if (!(plekken >= 1 && plekken <= 50)) fout("plekken_ongeldig", "Kies 1 tot en met 50 plekken.");
  const lessen = cursusLessen(c.id).filter((m) => tijdVan(m.begint_op) > Date.now());
  const n = Math.max(0, ...lessen.map((m) => bezet(m.id)));
  if (plekken < n) fout("plekken_te_weinig", `Er staan al ${n} deelnemers in deze cursus. Kies minstens zoveel plekken.`);
  for (const s of staat.lessoorten) {
    const momenten = staat.lesmomenten.filter((m) => m.lessoort_id === s.id);
    if (s.naam === c.naam && momenten.length > 0 && momenten.every((m) => m.cursus_id === c.id)) s.naam = naam;
  }
  Object.assign(c, { naam, prijs_cent: prijs, toelichting: String(args.p_toelichting ?? "").trim() });
  for (const m of lessen) m.max_deelnemers = plekken;
  bewaar();
  return null;
}

/** De afzenders in de proefmail zijn verzonnen; Sanne hoort bij het voorbeeldaccount met kind Fleur. */
const VOORBEELDEN: Record<string, { naam: string; soort: "cursist" | "site" }> = {
  "sanne.voorbeeld": { naam: "Sanne Voorbeeld", soort: "cursist" },
  "mark.voorbeeld": { naam: "Mark", soort: "cursist" },
  "lotte.voorbeeld": { naam: "Lotte", soort: "site" },
};
function afzender(email: string) {
  const k = staat.klanten.find((x) => x.email === email);
  return { email, naam: VOORBEELDEN[email]?.naam ?? k?.voornaam ?? null, soort: VOORBEELDEN[email]?.soort ?? (k ? "cursist" : "site") };
}

/** Zoals migratie 20261215000200: iedereen met een account, en wie zonder account iets betaalde. */
function beheerAccounts(uid: string | null) {
  alleenBeheer(uid);
  const nu = Date.now();
  const lessen = (klant?: string, ouder?: string) =>
    staat.boekingen.filter(
      (b) =>
        b.status === "geboekt" && ((!!klant && b.klant_id === klant) || (!!ouder && b.ouder_id === ouder)) &&
        tijdVan(staat.lesmomenten.find((m) => m.id === b.lesmoment_id)!.begint_op) > nu,
    ).length;
  const met = staat.profielen.flatMap((p) => {
    const g = staat.gebruikers.find((x) => x.id === p.id);
    if (!g || g.beheerder) return [];
    const kinderen = staat.kinderen.filter((c) => c.ouder_id === p.id);
    const email = g.email || "sanne.voorbeeld";
    return [{
      email, naam: `${p.voornaam} ${p.achternaam}`, telefoon: p.telefoon, account: true, bevestigd: g.bevestigd,
      sinds: kinderen[0]?.aangemaakt_op ?? new Date().toISOString(), kinderen: kinderen.map((c) => c.voornaam),
      lessen: lessen(staat.klanten.find((k) => k.email === email)?.id, p.id),
    }];
  });
  const zonder = staat.klanten.flatMap((k) => {
    const betaald = staat.betalingen.find((b) => b.klant_id === k.id && b.status === "betaald");
    if (!betaald || met.some((m) => m.email === k.email)) return [];
    return [{ email: k.email, naam: k.voornaam, telefoon: null, account: false, bevestigd: true, sinds: betaald.verloopt_op, kinderen: [], lessen: lessen(k.id) }];
  });
  return [...met, ...zonder].sort((a, b) => a.naam.localeCompare(b.naam, "nl"));
}

function klantkaart(uid: string | null, invoer: unknown) {
  alleenBeheer(uid);
  const email = String(invoer ?? "").trim().toLowerCase();
  const g = staat.gebruikers.find((x) => x.email === email && x.email) ?? (email === "sanne.voorbeeld" ? staat.gebruikers.find((x) => x.id === "proef-voorbeeldouder") : undefined);
  const p = staat.profielen.find((x) => x.id === g?.id);
  const k = staat.klanten.find((x) => x.email === email);
  const nu = Date.now();
  const voorbeeldkaart = email === "mark.voorbeeld"
    ? [{ naam: "Strippenkaart 5 lessen", saldo: 4, strippen_totaal: 5, geldig_tot: new Date(nu + 300 * DAG_MS).toISOString() }]
    : [];
  return {
    email, naam: p ? `${p.voornaam} ${p.achternaam}` : afzender(email).naam, telefoon: p?.telefoon ?? null, account: !!p || email in VOORBEELDEN,
    kinderen: staat.kinderen.filter((c) => c.ouder_id === g?.id).map((c) => c.voornaam),
    aangemeld_op: email === "lotte.voorbeeld" ? nl(2026, 12, 1, 12) : null, interesses: email === "lotte.voorbeeld" ? ["Werken aan je eigen project"] : [],
    kaarten: [
      ...voorbeeldkaart,
      ...staat.kaarten.filter((c) => c.klant_id === k?.id && c.status === "actief").map((c) => ({
        naam: staat.kaartsoorten.find((x) => x.id === c.kaartsoort_id)!.naam, saldo: c.saldo, strippen_totaal: c.strippen_totaal, geldig_tot: c.geldig_tot,
      })),
    ],
    lessen: staat.boekingen
      .filter((b) => b.status === "geboekt" && ((k && b.klant_id === k.id) || (g && b.ouder_id === g.id)))
      .map((b) => ({ b, m: staat.lesmomenten.find((m) => m.id === b.lesmoment_id)! }))
      .filter(({ m }) => tijdVan(m.begint_op) > nu)
      .sort((x, y) => x.m.begint_op.localeCompare(y.m.begint_op))
      .map(({ b, m }) => ({ les: soort(m).naam, begint_op: m.begint_op, betaalwijze: b.betaalwijze, kind: staat.kinderen.find((c) => c.id === b.kind_id)?.voornaam ?? null })),
  };
}

// ---------------------------------------------------------------------------------------------
// Teksten, lesblokken en foto's op de site. Foto's blijven verkleind in deze browser.
// ---------------------------------------------------------------------------------------------
const cursusteksten = () =>
  (staat.cursusteksten ??= CURSUSINFO.map((c, i) => ({
    id: c.id, titel: c.titel, opzet: c.opzet, voor_wie: c.voorWie, inbegrepen: c.inbegrepen, tekst: c.alineas.join("\n\n"),
    boeken_tekst: c.boeken?.tekst ?? null, boeken_knop: c.boeken?.knop ?? null, boeken_url: c.boeken?.url ?? null,
    zichtbaar: !c.verborgen, volgorde: i + 1,
  })));
const lesblokken = () =>
  (staat.lesblokken ??= CURSUSINFO.filter((c) => !c.verborgen).map((c, i) => ({
    id: `proef-blok-${c.id}`, titel: c.titel.slice(0, 40), tekst: c.opzet, foto_pad: null, foto_alt: null, foto_toestemming_op: null, zichtbaar: true, volgorde: i + 1,
  })));
const sitefotos = () => (staat.sitefotos ??= []);

function wisselVolgorde(uid: string | null, rijen: { id: string; volgorde: number }[], a: unknown, b: unknown) {
  alleenBeheer(uid);
  const [x, y] = [rijen.find((r) => r.id === a), rijen.find((r) => r.id === b)];
  if (x && y) [x.volgorde, y.volgorde] = [y.volgorde, x.volgorde];
  bewaar();
  return null;
}

export const proefFoto = (pad: string) => staat.fotos?.[pad] ?? "";

export async function proefFotoBewaren(uid: string | null, pad: string, blob: Blob): Promise<boolean> {
  if (!isBeheerder(uid)) return false;
  const beeld = await createImageBitmap(blob);
  const schaal = Math.min(1, 900 / beeld.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(beeld.width * schaal);
  canvas.height = Math.round(beeld.height * schaal);
  canvas.getContext("2d")!.drawImage(beeld, 0, 0, canvas.width, canvas.height);
  beeld.close();
  (staat.fotos ??= {})[pad] = canvas.toDataURL("image/jpeg", 0.7);
  if (bewaar()) return true;
  delete staat.fotos[pad]; // de opslag van de browser is vol
  return false;
}
export function proefFotoWissen(uid: string | null, paden: string[]): string[] {
  if (!isBeheerder(uid)) return [];
  const weg = paden.filter((p) => staat.fotos?.[p]);
  weg.forEach((p) => delete staat.fotos![p]);
  bewaar();
  return weg;
}

/** Wat een bezoeker van de site ziet: alleen zichtbare rijen, op volgorde. */
export function publiek(tabel: string): Rij[] {
  const rijen: { zichtbaar: boolean; volgorde: number }[] =
    tabel === "cursusteksten" ? cursusteksten() : tabel === "lesblokken" ? lesblokken() : tabel === "sitefotos" ? sitefotos() : [];
  return rijen.filter((r) => r.zichtbaar).sort((a, b) => a.volgorde - b.volgorde) as unknown as Rij[];
}

/** Bericht aan de deelnemers van een les: in de proef gaat er niets weg. */
export function proefLesMail(uid: string | null, lesmoment: unknown, tekst: unknown) {
  alleenBeheer(uid);
  if (typeof tekst !== "string" || !tekst.trim()) fout("mail_tekst", "Schrijf een bericht van hooguit 20.000 tekens.");
  const n = staat.boekingen.filter((b) => b.lesmoment_id === lesmoment && b.status === "geboekt").length;
  if (n === 0) fout("geen_deelnemers", "Er staan geen deelnemers bij deze les.");
  return { ok: true, kopie: true, vastgelegd: true, verstuurd: n, mislukt: 0 };
}

// ---------------------------------------------------------------------------------------------
// Mail (zoals de migratie 20261208000100_mail_postvak). Verzonnen voorbeelden zonder echte adressen:
// de proef staat op de samenwerkingspagina, waar geen e-mailadressen in de bestanden mogen.
// ---------------------------------------------------------------------------------------------
const EIGEN = "naald&raad";

function proefMail(): ProefMail {
  if (staat.mail) return staat.mail;
  const geleden = (uren: number) => new Date(Date.now() - uren * UUR_MS).toISOString();
  const g1 = "proef-gesprek-kids";
  const g2 = "proef-gesprek-strippen";
  staat.mail = {
    opgehaald: false,
    gesprekken: [
      { id: g1, email: "sanne.voorbeeld", onderwerp: "Stof meenemen naar de Kids Studio?", laatste_op: geleden(3), ongelezen: 1, afgehandeld: false },
      { id: g2, email: "mark.voorbeeld", onderwerp: "Strippenkaart", laatste_op: geleden(50), ongelezen: 0, afgehandeld: true },
    ],
    berichten: [
      {
        id: "proef-mail-1", gesprek_id: g1, richting: "in", van: "sanne.voorbeeld", aan: EIGEN, onderwerp: "Stof meenemen naar de Kids Studio?",
        datum: geleden(3), heeft_bijlage: false,
        tekst: "Hoi Judith,\n\nFleur komt woensdag naar de Kids Studio. Moet ze zelf stof meenemen, of is er stof bij jou?\n\nGroetjes,\nSanne",
      },
      {
        id: "proef-mail-2", gesprek_id: g2, richting: "in", van: "mark.voorbeeld", aan: EIGEN, onderwerp: "Strippenkaart",
        datum: geleden(52), heeft_bijlage: true,
        tekst: "Hallo,\n\nIk heb een strippenkaart gekocht, maar ik zie hem niet in mijn account. Hierbij het betaalbewijs.\n\nMark",
      },
      {
        id: "proef-mail-3", gesprek_id: g2, richting: "uit", van: EIGEN, aan: "mark.voorbeeld", onderwerp: "Re: Strippenkaart",
        datum: geleden(50), heeft_bijlage: false,
        tekst: "Hoi Mark,\n\nDank je. Koppel je account met de link uit de bevestigingsmail, dan staat de kaart erbij.\n\nGroet,\nJudith",
      },
    ],
  };
  bewaar();
  return staat.mail;
}

function alleenBeheer(uid: string | null) {
  if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor het beheer.");
}

function mailMarkeer(uid: string | null, gesprek: unknown, gelezen: unknown, afgehandeld: unknown) {
  alleenBeheer(uid);
  const g = proefMail().gesprekken.find((x) => x.id === gesprek);
  if (g) {
    if (gelezen === true) g.ongelezen = 0;
    if (typeof afgehandeld === "boolean") g.afgehandeld = afgehandeld;
    bewaar();
  }
  return null;
}

/** Nieuwe mail ophalen: de eerste keer komt er één voorbeeld bij, daarna is er niets nieuws. */
export function proefMailOphalen(uid: string | null) {
  alleenBeheer(uid);
  const m = proefMail();
  if (m.opgehaald) return { ok: true, opgeslagen: 0, overgeslagen: 0, meer: false };
  const nu = new Date().toISOString();
  const id = nieuwId();
  m.gesprekken.push({ id, email: "lotte.voorbeeld", onderwerp: "Les verzetten", laatste_op: nu, ongelezen: 1, afgehandeld: false });
  m.berichten.push({
    id: nieuwId(), gesprek_id: id, richting: "in", van: "lotte.voorbeeld", aan: EIGEN, onderwerp: "Les verzetten", datum: nu, heeft_bijlage: false,
    tekst: "Dag Judith,\n\nIk kan donderdag niet. Mag ik naar de les van de week erna?\n\nLotte",
  });
  m.opgehaald = true;
  bewaar();
  return { ok: true, opgeslagen: 1, overgeslagen: 1, meer: false };
}

/** Antwoorden: in de proef gaat er niets weg, het antwoord komt alleen in het gesprek. */
export function proefMailVersturen(uid: string | null, gesprek: unknown, tekst: unknown) {
  alleenBeheer(uid);
  const g = proefMail().gesprekken.find((x) => x.id === gesprek);
  if (!g) fout("gesprek_onbekend", "Dit gesprek bestaat niet.");
  const t = typeof tekst === "string" ? tekst.replace(/\r\n?/g, "\n").trim() : "";
  if (!t || t.length > 20000) fout("mail_tekst", "Schrijf een antwoord van hooguit 20.000 tekens.");
  const nu = new Date().toISOString();
  const onderwerp = /^\s*(re|antw)\s*:/i.test(g!.onderwerp) ? g!.onderwerp : `Re: ${g!.onderwerp}`;
  proefMail().berichten.push({ id: nieuwId(), gesprek_id: g!.id, richting: "uit", van: EIGEN, aan: g!.email, onderwerp, datum: nu, tekst: t, heeft_bijlage: false });
  g!.laatste_op = nu;
  g!.ongelezen = 0;
  bewaar();
  return { ok: true, kopie: true, vastgelegd: true };
}

// ---------------------------------------------------------------------------------------------
// Tabellen (zoals de afscherming in de echte database: een ouder ziet alleen het eigen account)
// ---------------------------------------------------------------------------------------------
type Rij = Record<string, unknown>;

export function lees(tabel: string, uid: string | null): Rij[] {
  switch (tabel) {
    case "kinderen":
      return staat.kinderen.filter((k) => k.ouder_id === uid);
    case "profielen":
      return staat.profielen.filter((p) => p.id === uid);
    case "lessoorten":
      return staat.lessoorten;
    case "lesmomenten":
      // De kalender in het beheer vraagt de lessoort erbij (lessoorten(naam, doelgroep)).
      return staat.lesmomenten.map((m) => ({ ...m, lessoorten: { naam: soort(m).naam, doelgroep: soort(m).doelgroep } }));
    case "mail_gesprekken":
      return isBeheerder(uid) ? proefMail().gesprekken : [];
    case "mail_berichten":
      return isBeheerder(uid) ? proefMail().berichten : [];
    case "kortingsacties":
      return isBeheerder(uid) ? proefActies() : [];
    case "kortingscodes":
      return isBeheerder(uid) ? codes() : [];
    case "eigen_acties":
      return isBeheerder(uid) ? eigenActies() : [];
    case "cursusteksten":
      return isBeheerder(uid) ? cursusteksten() : publiek(tabel);
    case "lesblokken":
      return isBeheerder(uid) ? lesblokken() : publiek(tabel);
    case "sitefotos":
      return isBeheerder(uid) ? sitefotos() : publiek(tabel);
    default:
      return [];
  }
}

/** Tabellen die de beheerder in de proef vrij mag aanvullen, wijzigen en leegmaken. */
function beheerTabel(tabel: string, uid: string | null): Rij[] | null {
  if (!isBeheerder(uid)) return null;
  const tabellen: Record<string, () => unknown> = { eigen_acties: eigenActies, cursusteksten, lesblokken, sitefotos };
  return (tabellen[tabel]?.() as Rij[] | undefined) ?? null;
}

export function voegToe(tabel: string, rijen: Rij[], uid: string | null): Rij[] {
  const eigen = tabel === "cursusteksten" ? null : beheerTabel(tabel, uid);
  if (eigen) {
    if (tabel === "lesblokken" && rijen.some((r) => eigen.some((x) => x.titel === r.titel))) fout("23505", "titel");
    const nieuw = rijen.map((r) => ({ id: nieuwId(), aangemaakt_op: new Date().toISOString(), ...r }));
    eigen.push(...nieuw);
    bewaar();
    return nieuw;
  }
  if (tabel === "kinderen") {
    if (!uid) fout("42501", "Niet ingelogd.");
    if (staat.kinderen.filter((k) => k.ouder_id === uid).length + rijen.length > 8) fout("23514", "Te veel kinderen.");
    const nieuw = rijen.map((r) => ({ id: nieuwId(), ouder_id: uid!, voornaam: String(r.voornaam).trim().slice(0, 40), aangemaakt_op: new Date().toISOString() }));
    staat.kinderen.push(...nieuw);
    bewaar();
    return nieuw;
  }
  if (tabel === "lesmomenten" && isBeheerder(uid)) {
    const nieuw = rijen.map((r) => ({
      id: nieuwId(), lessoort_id: String(r.lessoort_id), begint_op: new Date(String(r.begint_op)).toISOString(),
      max_deelnemers: Number(r.max_deelnemers) || 6, status: "gepland" as const, cursus_id: null,
    }));
    // Zoals de unieke index in de database: dezelfde les staat niet twee keer op hetzelfde moment.
    if (nieuw.some((n) => staat.lesmomenten.some((m) => m.lessoort_id === n.lessoort_id && m.begint_op === n.begint_op))) {
      fout("23505", "Deze les staat al op dat moment in het rooster.");
    }
    staat.lesmomenten.push(...nieuw);
    bewaar();
    return nieuw;
  }
  return fout("niet_in_proef", "Dit kan niet in de proefversie.");
}

export function wijzig(tabel: string, waarden: Rij, filter: (r: Rij) => boolean, uid: string | null): Rij[] {
  const eigen = beheerTabel(tabel, uid);
  if (eigen) {
    const rijen = eigen.filter(filter);
    rijen.forEach((r) => Object.assign(r, waarden, { id: r.id }));
    bewaar();
    return rijen;
  }
  if (tabel === "kortingsacties" && isBeheerder(uid)) {
    const rijen = proefActies().filter((r) => filter(r));
    const mag = ["aan", "tot", "procent", "korting_cent", "code_geldig_dagen"];
    rijen.forEach((r) => Object.assign(r, Object.fromEntries(Object.entries(waarden).filter(([k]) => mag.includes(k)))));
    bewaar();
    return rijen;
  }
  if (tabel === "profielen") {
    const rijen = staat.profielen.filter((p) => p.id === uid && filter(p));
    rijen.forEach((p) => Object.assign(p, waarden, { id: p.id }));
    bewaar();
    return rijen;
  }
  return fout("niet_in_proef", "Dit kan niet in de proefversie.");
}

export function verwijder(tabel: string, filter: (r: Rij) => boolean, uid: string | null): Rij[] {
  const eigen = tabel === "cursusteksten" ? null : beheerTabel(tabel, uid);
  if (eigen) {
    const weg = eigen.filter(filter);
    if (tabel === "eigen_acties" && weg.some((a) => staat.betalingen.some((p) => p.actie_id === a.id))) fout("23503", "Deze actie is al gebruikt.");
    weg.forEach((r) => eigen.splice(eigen.indexOf(r), 1));
    bewaar();
    return weg;
  }
  if (tabel === "kinderen") {
    const weg = staat.kinderen.filter((k) => k.ouder_id === uid && filter(k));
    const nu = Date.now();
    // Zoals de trigger kind_weg_aanmeldingen_af: aanmeldingen voor lessen die nog komen vervallen.
    for (const b of staat.boekingen) {
      const m = staat.lesmomenten.find((x) => x.id === b.lesmoment_id)!;
      if (weg.some((k) => k.id === b.kind_id) && b.status === "geboekt" && tijdVan(m.begint_op) > nu) b.status = "afgezegd";
    }
    staat.kinderen = staat.kinderen.filter((k) => !weg.includes(k));
    bewaar();
    return weg;
  }
  return fout("niet_in_proef", "Dit kan niet in de proefversie.");
}

// ---------------------------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------------------------
export function maakGebruiker(email: string, wachtwoord: string, meta: Record<string, string>): void {
  if (staat.gebruikers.some((g) => g.email === email)) return; // zelfde antwoord als bij een nieuw adres
  const id = nieuwId();
  staat.gebruikers.push({ id, email, wachtwoord, bevestigd: false, beheerder: false });
  if (meta.voornaam) {
    staat.profielen.push({
      id, voornaam: meta.voornaam, achternaam: meta.achternaam ?? "", telefoon: meta.telefoon ?? "",
      straat_huisnummer: null, postcode: null, woonplaats: null,
    });
  }
  bewaar();
}

/** In de proefversie komt er geen mail: dit doet wat de link in de bevestigingsmail zou doen. */
export function bevestig(email: string): Gebruiker | null {
  const g = staat.gebruikers.find((x) => x.email === email);
  if (!g) return null;
  g.bevestigd = true;
  staat.sessie = g.id;
  bewaar();
  return g;
}

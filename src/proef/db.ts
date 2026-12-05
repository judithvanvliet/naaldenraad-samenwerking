// Proefversie voor Judith: een nagebootste database in de browser.
// Alles blijft in localStorage van deze browser; er gaat niets naar een server.
// De spelregels volgen migratie 20261204000100_gratis_kinderlessen. Alleen gebouwd met `vite build --mode proef`.

const SLEUTEL = "nr-proef-v1";

export type Gebruiker = { id: string; email: string; wachtwoord: string; bevestigd: boolean; beheerder: boolean };
type Profiel = { id: string; voornaam: string; achternaam: string; telefoon: string; straat_huisnummer: string | null; postcode: string | null; woonplaats: string | null };
type Kind = { id: string; ouder_id: string; voornaam: string; aangemaakt_op: string };
type Lessoort = { id: string; naam: string; doelgroep: "kinderen" | "volwassenen"; strip_geldig: boolean; prijs_cent: number; duur_minuten: number; max_deelnemers: number };
type Lesmoment = { id: string; lessoort_id: string; begint_op: string; max_deelnemers: number; status: "gepland" | "afgezegd" };
type Boeking = { id: string; lesmoment_id: string; ouder_id: string; kind_id: string | null; status: string; aangemaakt_op: string };

export type Staat = {
  gebruikers: Gebruiker[];
  profielen: Profiel[];
  kinderen: Kind[];
  lessoorten: Lessoort[];
  lesmomenten: Lesmoment[];
  boekingen: Boeking[];
  sessie: string | null;
};

/** De beheerder in de proef. Inloggen gaat met een knop (logInAlsBeheer), niet met adres en wachtwoord:
 *  de proef staat op de samenwerkingspagina, waar geen e-mailadressen in de bestanden mogen. */
export const PROEF_BEHEERDER = "proef-judith";

const WORKSHOP = "proef-soort-workshop";

function begin(): Staat {
  const nu = new Date().toISOString();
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
    ],
    // Woensdag 23 december 2026, 10.00 en 11.15 uur Nederlandse tijd (wintertijd, UTC+1).
    lesmomenten: [
      { id: "proef-les-1000", lessoort_id: WORKSHOP, begint_op: "2026-12-23T09:00:00.000Z", max_deelnemers: 6, status: "gepland" },
      { id: "proef-les-1115", lessoort_id: WORKSHOP, begint_op: "2026-12-23T10:15:00.000Z", max_deelnemers: 6, status: "gepland" },
    ],
    boekingen: [
      { id: "proef-boeking-fleur", lesmoment_id: "proef-les-1115", ouder_id: "proef-voorbeeldouder", kind_id: "proef-kind-fleur", status: "geboekt", aangemaakt_op: nu },
    ],
    sessie: null,
  };
}

let staat: Staat = laad();

function laad(): Staat {
  try {
    const ruw = window.localStorage.getItem(SLEUTEL);
    if (ruw) return JSON.parse(ruw) as Staat;
  } catch {
    /* privévenster of kapotte data: opnieuw beginnen */
  }
  return begin();
}

export function bewaar() {
  try {
    window.localStorage.setItem(SLEUTEL, JSON.stringify(staat));
  } catch {
    /* zonder opslag werkt de proef tot de pagina wordt herladen */
  }
}

export const db = () => staat;

export function opnieuwBeginnen() {
  try {
    window.localStorage.removeItem(SLEUTEL);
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
  if (new Date(m.begint_op).getTime() <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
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
    staat.boekingen.push({ id: nieuwId(), lesmoment_id: m.id, ouder_id: uid!, kind_id: k, status: "geboekt", aangemaakt_op: nu });
  }
  bewaar();
  return { geboekt: n };
}

function mijnKinderaanmeldingen(uid: string | null) {
  if (!uid) fout("niet_ingelogd", "Log eerst in met je account.");
  const grens = Date.now() - 86400000;
  return staat.boekingen
    .filter((b) => b.status === "geboekt" && b.kind_id)
    .map((b) => ({ b, c: staat.kinderen.find((c) => c.id === b.kind_id), m: staat.lesmomenten.find((m) => m.id === b.lesmoment_id)! }))
    .filter(({ c, m }) => c && c.ouder_id === uid && new Date(m.begint_op).getTime() > grens)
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
  if (new Date(m.begint_op).getTime() <= Date.now()) fout("les_voorbij", "Deze les is al begonnen of voorbij.");
  b.status = "afgezegd";
  bewaar();
  return null;
}

function aanbod() {
  const nu = Date.now();
  return {
    proefmodus: false,
    afzegtermijn_uren: 24,
    max_kinderen_per_les: 2,
    kaarten: [],
    cursussen: [],
    agenda: staat.lesmomenten
      .filter((m) => new Date(m.begint_op).getTime() > nu)
      .sort((a, b) => a.begint_op.localeCompare(b.begint_op))
      .map((m) => {
        const s = soort(m);
        return {
          id: m.id, begint_op: m.begint_op, les: s.naam, doelgroep: s.doelgroep, strip_geldig: s.strip_geldig, prijs_cent: s.prijs_cent,
          duur_minuten: s.duur_minuten, status: m.status, vrij: Math.max(m.max_deelnemers - bezet(m.id), 0), plekken: m.max_deelnemers,
        };
      }),
  };
}

function rooster(uid: string | null) {
  if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor beheerders.");
  const nu = Date.now();
  return staat.lesmomenten
    .filter((m) => new Date(m.begint_op).getTime() > nu - 2 * 86400000)
    .sort((a, b) => a.begint_op.localeCompare(b.begint_op))
    .map((m) => ({
      id: m.id, les: soort(m).naam, begint_op: m.begint_op, status: m.status, plekken: m.max_deelnemers, bezet: bezet(m.id),
      deelnemers: staat.boekingen
        .filter((b) => b.lesmoment_id === m.id && ["geboekt", "te_laat_afgezegd", "niet_gekomen"].includes(b.status))
        .map((b) => {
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

/** Alle databasefuncties die de site aanroept. Onbekende functies geven een nette melding. */
export function rpc(naam: string, args: Record<string, unknown>, uid: string | null): unknown {
  switch (naam) {
    case "boek_aanbod":
      return aanbod();
    case "boek_gratis_kinderen":
      return boekGratisKinderen(uid, args.p_lesmoment as string, args.p_kinderen as string[]);
    case "mijn_kinderaanmeldingen":
      return mijnKinderaanmeldingen(uid);
    case "zeg_kinderaanmelding_af":
      return zegKinderaanmeldingAf(uid, args.p_boeking as string);
    case "beheer_rooster":
      return rooster(uid);
    case "ben_ik_beheerder":
      return isBeheerder(uid);
    case "beheer_niet_gekomen": {
      if (!isBeheerder(uid)) fout("geen_beheerder", "Alleen voor beheerders.");
      const b = staat.boekingen.find((x) => x.id === args.p_boeking);
      if (b) b.status = "niet_gekomen";
      bewaar();
      return null;
    }
    case "mijn_overzicht":
      return fout("onbekende_code", "Deze link klopt niet.");
    default:
      return fout("niet_in_proef", "Dit kan niet in de proefversie. Hier probeer je alleen het aanmelden voor de gratis workshop.");
  }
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
    default:
      return [];
  }
}

export function voegToe(tabel: string, rijen: Rij[], uid: string | null): Rij[] {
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
      id: nieuwId(), lessoort_id: String(r.lessoort_id), begint_op: String(r.begint_op), max_deelnemers: Number(r.max_deelnemers) || 6,
      status: "gepland" as const,
    }));
    staat.lesmomenten.push(...nieuw);
    bewaar();
    return nieuw;
  }
  return fout("niet_in_proef", "Dit kan niet in de proefversie.");
}

export function wijzig(tabel: string, waarden: Rij, filter: (r: Rij) => boolean, uid: string | null): Rij[] {
  if (tabel === "profielen") {
    const rijen = staat.profielen.filter((p) => p.id === uid && filter(p));
    rijen.forEach((p) => Object.assign(p, waarden, { id: p.id }));
    bewaar();
    return rijen;
  }
  return fout("niet_in_proef", "Dit kan niet in de proefversie.");
}

export function verwijder(tabel: string, filter: (r: Rij) => boolean, uid: string | null): Rij[] {
  if (tabel === "kinderen") {
    const weg = staat.kinderen.filter((k) => k.ouder_id === uid && filter(k));
    const nu = Date.now();
    // Zoals de trigger kind_weg_aanmeldingen_af: aanmeldingen voor lessen die nog komen vervallen.
    for (const b of staat.boekingen) {
      const m = staat.lesmomenten.find((x) => x.id === b.lesmoment_id)!;
      if (weg.some((k) => k.id === b.kind_id) && b.status === "geboekt" && new Date(m.begint_op).getTime() > nu) b.status = "afgezegd";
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

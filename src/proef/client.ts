// Proefversie: vervangt de Supabase-client (zie vite.config.ts, mode "proef").
// Alleen het deel dat de site gebruikt: inloggen, registreren, een paar tabellen en de databasefuncties.
import { PROEF_BEHEERDER, ProefFout, bevestig, bewaar, db, lees, maakGebruiker, proefFotoBewaren, proefFotoWissen, rpc, verwijder, voegToe, wijzig, type Gebruiker } from "./db";

type Rij = Record<string, unknown>;
type Fout = { code: string; message: string; details?: string; status?: number };
type Antwoord<T> = { data: T | null; error: Fout | null };
type Luisteraar = (gebeurtenis: string, sessie: unknown) => void;

const luisteraars = new Set<Luisteraar>();

function sessieVan(g: Gebruiker | undefined) {
  if (!g) return null;
  const p = db().profielen.find((x) => x.id === g.id);
  const user = {
    id: g.id, email: g.email, aud: "authenticated", role: "authenticated",
    email_confirmed_at: g.bevestigd ? new Date().toISOString() : null,
    user_metadata: p ? { voornaam: p.voornaam } : {}, app_metadata: {}, created_at: new Date().toISOString(),
  };
  return {
    access_token: `proef-${g.id}`, refresh_token: "proef", token_type: "bearer", expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600, user,
  };
}

const huidige = () => sessieVan(db().gebruikers.find((g) => g.id === db().sessie));
const uid = () => db().sessie;

function meld(gebeurtenis: string) {
  const s = huidige();
  luisteraars.forEach((l) => setTimeout(() => l(gebeurtenis, s), 0));
}

const foutVan = (e: unknown): Fout =>
  e instanceof ProefFout ? { code: "P0001", details: e.code, message: e.message } : { code: "onbekend", message: String(e) };

/** Inloggen als de beheerder van de proef (knop op het inlogscherm van het beheer). */
export function logInAlsBeheer() {
  db().sessie = PROEF_BEHEERDER;
  bewaar();
  meld("SIGNED_IN");
}

/** Doet wat de link in de bevestigingsmail doet: account bevestigen en inloggen. */
export function bevestigEnLogIn(email: string): boolean {
  const g = bevestig(email);
  if (g) meld("SIGNED_IN");
  return !!g;
}

// ---------------------------------------------------------------------------------------------
class Vraag implements PromiseLike<Antwoord<unknown>> {
  private soort: "select" | "insert" | "update" | "delete" = "select";
  private terug = false;
  private filters: [string, unknown][] = [];
  private grenzen: ((r: Rij) => boolean)[] = [];
  private volgorde: { kolom: string; op: boolean } | null = null;
  private enkel: "single" | "maybe" | null = null;
  private waarden: Rij | Rij[] = {};

  constructor(private tabel: string) {}

  select() {
    if (this.soort === "select") return this;
    this.terug = true;
    return this;
  }
  insert(rijen: Rij | Rij[]) {
    this.soort = "insert";
    this.waarden = rijen;
    return this;
  }
  update(waarden: Rij) {
    this.soort = "update";
    this.waarden = waarden;
    return this;
  }
  delete() {
    this.soort = "delete";
    return this;
  }
  eq(kolom: string, waarde: unknown) {
    this.filters.push([kolom, waarde]);
    return this;
  }
  // De kalender in het beheer vraagt de lessen van één maand op.
  gte(kolom: string, waarde: string) {
    this.grenzen.push((r) => String(r[kolom]) >= waarde);
    return this;
  }
  lt(kolom: string, waarde: string) {
    this.grenzen.push((r) => String(r[kolom]) < waarde);
    return this;
  }
  order(kolom: string, opties?: { ascending?: boolean }) {
    this.volgorde = { kolom, op: opties?.ascending !== false };
    return this;
  }
  single() {
    this.enkel = "single";
    return this;
  }
  maybeSingle() {
    this.enkel = "maybe";
    return this;
  }

  private voer(): Antwoord<unknown> {
    const past = (r: Rij) => this.filters.every(([k, w]) => r[k] === w) && this.grenzen.every((g) => g(r));
    try {
      let rijen: Rij[];
      if (this.soort === "select") rijen = lees(this.tabel, uid()).filter(past);
      else if (this.soort === "insert") rijen = voegToe(this.tabel, Array.isArray(this.waarden) ? this.waarden : [this.waarden], uid());
      else if (this.soort === "update") rijen = wijzig(this.tabel, this.waarden as Rij, past, uid());
      else rijen = verwijder(this.tabel, past, uid());
      rijen = rijen.map((r) => ({ ...r }));
      if (this.volgorde) {
        const { kolom, op } = this.volgorde;
        rijen.sort((a, b) => String(a[kolom]).localeCompare(String(b[kolom]), undefined, { numeric: typeof a[kolom] === "number" }) * (op ? 1 : -1));
      }
      if (this.soort !== "select" && !this.terug) return { data: null, error: null };
      if (this.enkel === "maybe") return { data: rijen[0] ?? null, error: null };
      if (this.enkel === "single") {
        return rijen.length === 1 ? { data: rijen[0], error: null } : { data: null, error: { code: "PGRST116", message: "Geen of meer rijen." } };
      }
      return { data: rijen, error: null };
    } catch (e) {
      const f = foutVan(e);
      // Tabelfouten komen in de echte database met de Postgres-code, niet als P0001.
      return { data: null, error: f.details && /^\d/.test(f.details) ? { code: f.details, message: f.message } : f };
    }
  }

  then<A = Antwoord<unknown>, B = never>(ok?: ((v: Antwoord<unknown>) => A | PromiseLike<A>) | null, nee?: ((r: unknown) => B | PromiseLike<B>) | null) {
    return Promise.resolve(this.voer()).then(ok, nee);
  }
}

// ---------------------------------------------------------------------------------------------
const authFout = (code: string, status = 400): Fout => ({ code, status, message: code });

export const supabase = {
  from: (tabel: string) => new Vraag(tabel),
  rpc: async (naam: string, args: Rij = {}): Promise<Antwoord<unknown>> => {
    try {
      return { data: rpc(naam, args, uid()), error: null };
    } catch (e) {
      return { data: null, error: foutVan(e) };
    }
  },
  storage: {
    from: () => ({
      upload: async (pad: string, blob: Blob, _opties?: unknown) =>
        (await proefFotoBewaren(uid(), pad, blob))
          ? { data: { path: pad }, error: null }
          : { data: null, error: { message: "De foto past niet meer in deze browser." } },
      remove: async (paden: string[]) => ({ data: proefFotoWissen(uid(), paden).map((name) => ({ name })), error: null }),
      getPublicUrl: () => ({ data: { publicUrl: "" } }),
    }),
  },
  auth: {
    getSession: async () => ({ data: { session: huidige() }, error: null }),
    getUser: async () => ({ data: { user: huidige()?.user ?? null }, error: null }),
    onAuthStateChange(l: Luisteraar) {
      luisteraars.add(l);
      setTimeout(() => l("INITIAL_SESSION", huidige()), 0);
      return { data: { subscription: { unsubscribe: () => luisteraars.delete(l) } } };
    },
    async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, string> } }) {
      maakGebruiker(email.trim().toLowerCase(), password, options?.data ?? {});
      return { data: { user: null, session: null }, error: null };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const g = db().gebruikers.find((x) => x.email === email.trim().toLowerCase());
      if (!g || !g.wachtwoord || g.wachtwoord !== password) return { data: { session: null }, error: authFout("invalid_credentials") };
      if (!g.bevestigd) return { data: { session: null }, error: authFout("email_not_confirmed") };
      db().sessie = g.id;
      bewaar();
      meld("SIGNED_IN");
      return { data: { session: huidige() }, error: null };
    },
    async signOut() {
      db().sessie = null;
      bewaar();
      meld("SIGNED_OUT");
      return { error: null };
    },
    async updateUser({ password }: { password?: string }) {
      const g = db().gebruikers.find((x) => x.id === uid());
      if (!g) return { data: { user: null }, error: authFout("not_authenticated", 401) };
      if (password) g.wachtwoord = password;
      bewaar();
      meld("USER_UPDATED");
      return { data: { user: huidige()?.user ?? null }, error: null };
    },
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    signInWithOtp: async () => ({ data: {}, error: null }),
  },
};

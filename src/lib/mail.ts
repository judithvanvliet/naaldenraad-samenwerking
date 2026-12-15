// Mail in het beheer: gesprekken lezen uit de database, nieuwe mail ophalen en antwoorden via de Edge Functions.
// De mailbox zelf staat bij Mijndomein; hier staat alleen mail van en aan bekende adressen (klanten, aanmeldingen,
// accounts). Plan: kluis, 2026-12-06 Plan mailprogramma in het beheer.
import { supabase } from "@/integrations/supabase/client";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

export type Gesprek = {
  id: string;
  email: string;
  onderwerp: string;
  laatste_op: string;
  ongelezen: number;
  afgehandeld: boolean;
};

export type MailBericht = {
  id: string;
  richting: "in" | "uit";
  van: string;
  aan: string;
  onderwerp: string;
  datum: string;
  tekst: string;
  heeft_bijlage: boolean;
};

const MELDING = "Er ging iets mis. Probeer het later opnieuw.";

export async function gesprekken(): Promise<Gesprek[]> {
  const { data, error } = await supabase
    .from("mail_gesprekken")
    .select("id, email, onderwerp, laatste_op, ongelezen, afgehandeld")
    .order("laatste_op", { ascending: false });
  if (error) throw new Error(MELDING);
  return (data ?? []) as Gesprek[];
}

export async function berichten(gesprek: string): Promise<MailBericht[]> {
  const { data, error } = await supabase
    .from("mail_berichten")
    .select("id, richting, van, aan, onderwerp, datum, tekst, heeft_bijlage")
    .eq("gesprek_id", gesprek)
    .order("datum", { ascending: true });
  if (error) throw new Error(MELDING);
  return (data ?? []) as MailBericht[];
}

export async function markeer(gesprek: string, wat: { gelezen?: boolean; afgehandeld?: boolean }): Promise<void> {
  const { error } = await supabase.rpc("beheer_mail_markeer", {
    p_gesprek: gesprek,
    p_gelezen: wat.gelezen ?? null,
    p_afgehandeld: wat.afgehandeld ?? null,
  });
  if (error) throw new Error(MELDING);
}

type Uitkomst = { ok: boolean; code?: string; fout?: string; [k: string]: unknown };

async function roepAan(functie: "mail-ophalen" | "mail-versturen", body: unknown): Promise<Uitkomst> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, fout: "Log opnieuw in." };
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/${functie}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const j = (await r.json().catch(() => null)) as Uitkomst | null;
    return j && typeof j.ok === "boolean" ? j : { ok: false, fout: MELDING };
  } catch {
    return { ok: false, fout: "Geen verbinding. Probeer het opnieuw." };
  }
}

export type Opgehaald = { ok: true; opgeslagen: number; overgeslagen: number; meer: boolean } | { ok: false; code?: string; fout: string };

export async function ophalen(): Promise<Opgehaald> {
  const u = await roepAan("mail-ophalen", {});
  if (!u.ok) return { ok: false, code: u.code, fout: u.fout ?? MELDING };
  return { ok: true, opgeslagen: Number(u.opgeslagen ?? 0), overgeslagen: Number(u.overgeslagen ?? 0), meer: u.meer === true };
}

export type Verstuurd = { ok: true; kopie: boolean } | { ok: false; code?: string; fout: string };

export async function versturen(gesprek: string, tekst: string): Promise<Verstuurd> {
  const u = await roepAan("mail-versturen", { gesprek, tekst });
  if (!u.ok) return { ok: false, code: u.code, fout: u.fout ?? MELDING };
  return { ok: true, kopie: u.kopie !== false };
}

export type Deelnemersmail = { ok: true; verstuurd: number; mislukt: number } | { ok: false; code?: string; fout: string };

/** Bericht aan alle deelnemers van een les. De ontvangers bepaalt de database, niet de browser. */
export async function mailDeelnemers(lesmoment: string, tekst: string): Promise<Deelnemersmail> {
  const u = await roepAan("mail-versturen", { lesmoment, tekst });
  if (!u.ok) return { ok: false, code: u.code, fout: u.fout ?? MELDING };
  return { ok: true, verstuurd: Number(u.verstuurd ?? 0), mislukt: Number(u.mislukt ?? 0) };
}

/** Wie er achter een adres zit: iemand die lessen volgt of een account heeft, of iemand die alleen het formulier invulde. */
export type Afzender = { email: string; naam: string | null; soort: "cursist" | "site" };

export async function afzenders(): Promise<Map<string, Afzender>> {
  const { data, error } = await supabase.rpc("beheer_mail_afzenders");
  if (error) throw new Error(MELDING);
  return new Map(((data ?? []) as Afzender[]).map((a) => [a.email, a]));
}

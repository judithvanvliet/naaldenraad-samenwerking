import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// De enige weg naar boekingen vanuit de site: public.aanbod() om te lezen en public.boek() om te handelen.
// De database houdt de regels (capaciteit, 15 minuten vasthouden, eigen kinderen); dit is alleen de vertaling.

export type Lesmoment = {
  id: string;
  begint_op: string;
  les: string;
  doelgroep: "volwassenen" | "kinderen";
  duur_minuten: number;
  toelichting: string;
  lesblok_id: string | null;
  plekken: number;
  vrij: number;
};

export type Actie = "vasthouden" | "bevestigen" | "loslaten" | "afzeggen";

export const VASTHOUDEN_MINUTEN = 15;
export const LESLOCATIE = "Cultureclub Noordwijk";

export class BoekFout extends Error {
  constructor(public code: string, bericht: string) {
    super(bericht);
  }
}

function vertaal(error: PostgrestError): BoekFout {
  // P0001 komt uit privaat.boek_fout: de tekst is al voor de bezoeker geschreven, de code staat in details.
  if (error.code === "P0001") return new BoekFout(error.details ?? "onbekend", error.message);
  if (error.code === "42501") return new BoekFout("niet_ingelogd", "Log opnieuw in en probeer het nog eens.");
  return new BoekFout("onbekend", "Er ging iets mis. Probeer het later opnieuw.");
}

export async function haalAanbod(lesblok?: string): Promise<Lesmoment[]> {
  const { data, error } = await supabase.rpc("aanbod", lesblok ? { p_lesblok: lesblok } : {});
  if (error) throw vertaal(error);
  return (data as Lesmoment[]) ?? [];
}

export async function boek(actie: Actie, lesmoment: string, kinderen?: string[]): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc("boek", { p_actie: actie, p_lesmoment: lesmoment, p_kinderen: kinderen ?? null });
  if (error) throw vertaal(error);
  return data as Record<string, unknown>;
}

const datumFormaat = new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Amsterdam" });
const tijdFormaat = new Intl.DateTimeFormat("nl-NL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" });

export function datum(iso: string): string {
  return datumFormaat.format(new Date(iso));
}

/** "14.00 – 15.30 uur" */
export function tijdvak(iso: string, minuten: number): string {
  const start = new Date(iso);
  const eind = new Date(start.getTime() + minuten * 60000);
  const t = (d: Date) => tijdFormaat.format(d).replace(":", ".");
  return `${t(start)} – ${t(eind)} uur`;
}

// Voor functies die alleen het beheer mag aanroepen: de inlog van de aanroeper controleren in de database.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";

/** Geeft een client met de rechten van de aanroeper als die beheerder is, anders null. */
export async function alsBeheerder(req: Request, url: string, anonKey: string): Promise<SupabaseClient | null> {
  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  const client = createClient(url, anonKey, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.rpc("ben_ik_beheerder");
  return !error && data === true ? client : null;
}

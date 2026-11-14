// Interesses uit het aanmeldformulier. De vinkjes volgen de zichtbare lesblokken (tabel lesblokken),
// dus de toegestane waarden zijn de titels van die blokken op het moment van aanmelden.

export const MAX_INTERESSES = 6;
export const MAX_TITEL = 40;

/** Vormcontrole vóór Turnstile: array van korte strings. Geeft de ontdubbelde lijst, of null als het niet klopt. */
export function leesInteresses(ruw: unknown): string[] | null {
  if (!Array.isArray(ruw) || ruw.length > MAX_INTERESSES) return null;
  if (!ruw.every((i) => typeof i === "string" && i.length >= 1 && i.length <= MAX_TITEL)) return null;
  return [...new Set(ruw as string[])];
}

/**
 * Toetst de gekozen interesses tegen de titels van de zichtbare lesblokken.
 * - titels === null: de blokken konden niet worden opgehaald. De aanmelding gaat dan door zonder interesses,
 *   zodat een storing nooit een inschrijving tegenhoudt.
 * - Een titel die niet (meer) zichtbaar is, valt weg: wie de pagina openhad terwijl Judith een blok uitzette of
 *   hernoemde, kan zich dan gewoon aanmelden. Opgeslagen wordt alleen wat op dat moment op de site staat.
 */
export function toetsInteresses(gekozen: string[], titels: string[] | null): string[] {
  if (titels === null) return [];
  const toegestaan = new Set(titels);
  return gekozen.filter((i) => toegestaan.has(i));
}

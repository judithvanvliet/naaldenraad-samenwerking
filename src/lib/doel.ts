import { veiligDoel } from "@/lib/account";

// Waar iemand heen wilde voordat hij moest registreren of inloggen, zodat de bevestigingslink daar weer uitkomt.
const SLEUTEL = "naaldenraad-doel";

export function onthoudDoel(doel: string) {
  try {
    window.localStorage.setItem(SLEUTEL, veiligDoel(doel));
  } catch {
    /* privémodus: dan maar naar Mijn account */
  }
}

/** Geeft het bewaarde doel één keer terug en wist het daarna. */
export function haalDoel(): string | null {
  try {
    const d = window.localStorage.getItem(SLEUTEL);
    window.localStorage.removeItem(SLEUTEL);
    return d ? veiligDoel(d) : null;
  } catch {
    return null;
  }
}

// localStorage kan ontbreken of gooien (privévenster, geblokkeerde opslag).
export function leesVlag(sleutel: string): boolean {
  try {
    return window.localStorage.getItem(sleutel) === "1";
  } catch {
    return false;
  }
}

export function zetVlag(sleutel: string): void {
  try {
    window.localStorage.setItem(sleutel, "1");
  } catch {
    /* geen opslag beschikbaar: dan zien we het startscherm een volgende keer opnieuw */
  }
}

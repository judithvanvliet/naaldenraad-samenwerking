// CSV voor Excel (NL): puntkomma als scheidingsteken, UTF-8 met BOM.
// Cellen die met = + - @ beginnen krijgen een apostrof, tegen formule-injectie in Excel.
function cel(waarde: string): string {
  let v = waarde;
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

export function naarCsv(koppen: string[], rijen: string[][]): string {
  const regels = [koppen, ...rijen].map((r) => r.map(cel).join(";"));
  return "﻿" + regels.join("\r\n") + "\r\n";
}

export function downloadTekst(bestandsnaam: string, inhoud: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([inhoud], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = bestandsnaam;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Blad In beeld: de route van het stappenplan als tekening. Voorvoegsel: ib.
   Geen eigen gegevens: alles komt uit gegevens/stappenplan.js (STAPPENPLAN) en uit de vinkjes
   in de opslag. De tekening loopt dus mee met het stappenplan.
   Extra velden in STAPPENPLAN die alleen dit blad gebruikt:
     beeld: { start: "...", doel: "..." }   begin- en eindpunt van de route
     groep.beeld: false                     deze groep staat niet als fase op de route
   Dit blad zit niet in het startpakket; het is voor deze klant toegevoegd. */
function ibFasen() {
  return ((typeof STAPPENPLAN !== "undefined" && STAPPENPLAN.groepen) || []).filter(function (g) { return g.beeld !== false; });
}
function ibStap(s) {
  var af = spAf(s);
  return '<li class="ib-stap' + (af ? " af" : "") + '"><span class="ib-stip ib-' + kbH(s.wie) + '" aria-hidden="true">' + (af ? "✓" : "") + "</span>"
    + '<span class="ib-naam">' + kbT(s.titel) + (af ? ' <span class="ib-klaar">gedaan</span>' : "") + "</span>"
    + '<span class="ib-wie">' + kbH(spRol(s.wie)) + "</span></li>";
}
function ibBlad() {
  if (typeof STAPPENPLAN === "undefined") return '<p class="leeg">Er is nog geen stappenplan.</p>';
  var B = STAPPENPLAN.beeld || {}, fasen = ibFasen(), nu = -1;
  fasen.forEach(function (g, n) { var t = spTel(g.items || []); if (nu < 0 && t[0] < t[1]) nu = n; });
  var klaar = nu < 0;
  var h = "<h2>De route in beeld</h2>"
    + '<p class="intro">' + kbU("Zo lopen we van waar je nu staat naar het doel. De tekening volgt de vinkjes in het stappenplan.", "Zo lopen we van waar u nu staat naar het doel. De tekening volgt de vinkjes in het stappenplan.") + "</p>"
    + '<ul class="ib-legenda" aria-label="Wie doet wat">' + ["klant", "wij", "samen"].map(function (w) {
      return '<li><span class="ib-stip ib-' + w + '" aria-hidden="true"></span>' + kbH(spRol(w)) + "</li>";
    }).join("") + "</ul>";
  h += '<ol class="ib-route">';
  if (B.start) h += '<li class="ib-punt af"><span class="ib-bol" aria-hidden="true">✓</span><p class="ib-eind">' + kbT(B.start) + "</p></li>";
  fasen.forEach(function (g, n) {
    var t = spTel(g.items || []), af = t[1] > 0 && t[0] === t[1], hier = n === nu;
    h += '<li class="ib-punt' + (af ? " af" : "") + (hier ? " nu" : "") + '"><span class="ib-bol" aria-hidden="true">' + (af ? "✓" : n + 1) + "</span>"
      + '<div class="ib-kaart">' + (hier ? '<p class="ib-hier">Hier zijn we</p>' : "")
      + "<h3>" + kbH(g.titel) + "</h3>"
      + '<p class="ib-tel">' + t[0] + " van " + t[1] + " gedaan</p>"
      + '<ul class="ib-stappen">' + (g.items || []).filter(function (s) { return !s.doorlopend; }).map(ibStap).join("") + "</ul></div></li>";
  });
  if (B.doel) h += '<li class="ib-punt ib-doel' + (klaar ? " af" : "") + '"><span class="ib-bol" aria-hidden="true">' + (klaar ? "✓" : "★") + '</span><p class="ib-eind">' + kbT(B.doel) + "</p></li>";
  h += "</ol>";
  if (kbBladAan("stappenplan")) h += '<p><a href="#/stappenplan">' + kbU("Bekijk de stappen en vink af", "Bekijk de stappen en vink af") + "</a></p>";
  if (STAPPENPLAN.versie) h += '<p class="status">Bijgewerkt op ' + kbDatum(STAPPENPLAN.versie) + "</p>";
  return h;
}

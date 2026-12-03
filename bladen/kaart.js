/* Blad Zo werkt je site: de praatplaat als kaart. Voorvoegsel: kt.
   De inhoud staat in gegevens/kaart.js (KAART). Wat bij een onderdeel klaar is, volgt de vinkjes in de
   opslag (stappen uit gegevens/stappenplan.js). De mijlpalen zijn de groepen van het stappenplan met
   een veld `wanneer`. Het rekenvoorbeeld rekent in de browser; er wordt niets bewaard.
   Dit blad zit niet in het startpakket; het is voor deze klant toegevoegd. */
var KT_ICONEN = {
  persoon: '<circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5"></path>',
  scherm: '<rect x="3" y="4" width="18" height="14" rx="2"></rect><path d="M3 8h18M8 21h8"></path>',
  slot: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"></path><path d="M9 12l2 2 4-4"></path>',
  database: '<ellipse cx="12" cy="6" rx="7" ry="3"></ellipse><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"></path>',
  sleutel: '<rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path>',
  wereld: '<circle cx="12" cy="12" r="9"></circle><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"></path>',
  code: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"></path>',
  betalen: '<rect x="3" y="6" width="18" height="12" rx="2"></rect><path d="M3 10h18M7 15h3"></path>'
};
function ktIcoon(naam, maat) {
  return '<svg class="kt-icoon" width="' + (maat || 34) + '" height="' + (maat || 34) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (KT_ICONEN[naam] || "") + "</svg>";
}
function ktStap(id) {
  var s = null; if (typeof spAlle === "function") spAlle().forEach(function (x) { if (x.id === id) s = x; });
  return s;
}
/* Stand van een rij stappen: [gedaan, totaal]. Onbekende id's tellen niet mee. */
function ktStand(ids) {
  var lijst = (ids || []).map(ktStap).filter(function (s) { return s && !s.doorlopend; });
  return [lijst.filter(spAf).length, lijst.length];
}
function ktLabel(t) {
  if (!t[1]) return "";
  if (t[0] === t[1]) return '<span class="kt-stand kt-klaar">Klaar</span>';
  if (t[0] > 0) return '<span class="kt-stand kt-bezig">' + t[0] + " van " + t[1] + " klaar</span>";
  return '<span class="kt-stand kt-straks">Komt nog</span>';
}
function ktEuro(n) {
  return "€ " + n.toLocaleString("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ---------- onderdelen: aanklikken toont de uitleg ---------- */
function ktAlleOnderdelen() { return (KAART.keten || []).concat(KAART.naast || []); }
function ktOnderdeel(o, soort) {
  var gekozen = KB.ktKeuze === o.id;
  return '<button type="button" class="kt-blok kt-' + soort + (o.accent ? " kt-accent" : "") + (gekozen ? " gekozen" : "")
    + '" data-actie="kt-kies" data-id="' + kbH(o.id) + '" aria-expanded="' + (gekozen ? "true" : "false") + '" aria-controls="kt-uitleg">'
    + ktIcoon(o.icoon) + '<span class="kt-blok-tekst"><b>' + kbH(o.naam) + "</b><span>" + kbH(o.kort) + "</span>"
    + ktLabel(ktStand(o.stappen)) + "</span></button>";
}
function ktPijl(terug) {
  return '<span class="kt-pijl" aria-hidden="true"><svg width="34" height="24" viewBox="0 0 34 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">'
    + (terug ? '<path d="M32 12H4M12 4l-8 8 8 8"></path>' : '<path d="M2 12h28M22 4l8 8-8 8"></path>') + "</svg></span>";
}
function ktUitleg() {
  var o = null; ktAlleOnderdelen().forEach(function (x) { if (x.id === KB.ktKeuze) o = x; });
  if (!o) return '<div id="kt-uitleg" class="kt-uitleg leeg-uitleg" aria-live="polite"><p>Klik op een onderdeel hierboven voor meer uitleg en wat er nog moet gebeuren.</p></div>';
  var stappen = (o.stappen || []).map(ktStap).filter(Boolean);
  return '<div id="kt-uitleg" class="kt-uitleg" aria-live="polite"><h3>' + kbH(o.naam) + (o.dienst ? ' <span class="tel">· ' + kbH(o.dienst) + "</span>" : "") + "</h3>"
    + "<p>" + kbT(o.meer || o.kort) + "</p>"
    + (stappen.length ? '<ul class="ib-stappen">' + stappen.map(ibStap).join("") + "</ul>"
      + (kbBladAan("stappenplan") ? '<p><a href="#/stappenplan">Naar het stappenplan</a></p>' : "") : "")
    + "</div>";
}
KB_ACTIES["kt-kies"] = function (el) {
  var id = el.getAttribute("data-id");
  KB.ktKeuze = KB.ktKeuze === id ? "" : id;
  kbTeken();
  var knop = document.querySelector('[data-actie="kt-kies"][data-id="' + id.replace(/"/g, "") + '"]');
  if (knop) knop.focus();
};

/* ---------- mijlpalen uit het stappenplan ---------- */
function ktMijlpalen() {
  var groepen = ((typeof STAPPENPLAN !== "undefined" && STAPPENPLAN.groepen) || []).filter(function (g) { return g.wanneer; });
  if (!groepen.length) return "";
  var nu = -1;
  groepen.forEach(function (g, n) { var t = spTel(g.items || []); if (nu < 0 && t[0] < t[1]) nu = n; });
  return '<div class="kt-mijlpalen">' + groepen.map(function (g, n) {
    var t = spTel(g.items || []), af = t[1] > 0 && t[0] === t[1];
    return '<details class="kt-mijlpaal' + (af ? " af" : "") + (n === nu ? " nu" : "") + '"' + (n === nu ? " open" : "") + ">"
      + '<summary><span class="kt-mp-kop"><b>' + kbH(g.titel) + '</b><span class="kt-wanneer">' + kbH(g.wanneer) + "</span></span>"
      + (n === nu ? '<span class="ib-hier">Hier zijn we</span> ' : "")
      + '<span class="tel">' + (af ? "Klaar" : t[0] + " van " + t[1] + " gedaan") + "</span>"
      + (t[1] ? '<span class="balk kt-balk" aria-hidden="true"><span style="width:' + Math.round(t[0] / t[1] * 100) + '%"></span></span>' : "")
      + "</summary>"
      + (g.uitleg ? '<p class="intro">' + kbT(g.uitleg) + "</p>" : "")
      + '<ul class="ib-stappen">' + (g.items || []).filter(function (s) { return !s.doorlopend; }).map(ibStap).join("") + "</ul></details>";
  }).join("") + "</div>"
    + (STAPPENPLAN.later ? '<p class="kt-later">' + kbT(STAPPENPLAN.later) + "</p>" : "");
}

/* ---------- wat is van jou ---------- */
function ktAccounts() {
  return '<div class="kt-accounts">' + (KAART.accounts || []).map(function (a) {
    var extra = "";
    if (a.stap) { var s = ktStap(a.stap); if (s) extra += spAf(s) ? '<span class="kt-stand kt-klaar">Geregeld</span>' : '<span class="kt-stand kt-straks">' + kbH(s.titel) + "</span>"; }
    if (a.vraag && !kbVoorbeeld()) {
      var ant = kbAntwoord("vragen", a.vraag), k = ant && ant.waarde ? ant.waarde.keuze : "";
      if (k) extra += '<span class="kt-keuze">' + kbU("Jouw keuze", "Uw keuze") + ": " + kbH(k) + "</span>";
    }
    return '<div class="kt-account"><p><b>' + kbH(a.naam) + "</b>" + (a.bij ? ' <span class="kt-bij">' + kbH(a.bij) + "</span>" : "") + "</p>"
      + '<p class="bij">' + kbH(a.wat) + "</p>" + extra + "</div>";
  }).join("") + "</div>";
}

/* ---------- vaste lasten, met rekenvoorbeeld ---------- */
function ktReken(n) {
  var p = (KAART.lasten || {}).ideal || 0;
  return n + (n === 1 ? " betaling met iDEAL kost" : " betalingen met iDEAL kosten") + " bij Mollie samen <b>" + ktEuro(n * p) + "</b> per maand. Een abonnement komt er niet bij.";
}
function ktInvoer(e) {
  if (!e.target || e.target.id !== "kt-aantal") return;
  var n = Math.max(0, Math.min(400, parseInt(e.target.value, 10) || 0));
  KB.ktAantal = n;
  var uit = document.getElementById("kt-uitkomst"), getal = document.getElementById("kt-aantal-getal");
  if (uit) uit.innerHTML = ktReken(n);
  if (getal) getal.textContent = n;
  var bv = document.getElementById("kt-bv-tabel");
  if (bv) bv.outerHTML = ktBvTabel(n);
}
document.addEventListener("input", ktInvoer);

/* ---------- vergelijking betaaldiensten, uitklapbaar ---------- */
function ktBvKosten(d, n) {
  if (d.som === false) return null;
  return (d.vast || 0) + Math.max(0, n - (d.inbegrepen || 0)) * (d.per || 0);
}
function ktBvTabel(n) {
  var B = (KAART.lasten || {}).betaaldiensten || {};
  /* Vaste volgorde uit de gegevens: niet sorteren op de som, want bij een dienst met "extra" is die som
     te laag (dat deel hangt af van de bedragen en telt niet mee). */
  var lijst = B.diensten || [];
  return '<div id="kt-bv-tabel" class="kt-tabel kt-bv" role="table" aria-label="Betaaldiensten vergeleken bij ' + n + ' betalingen per maand">'
    + '<div class="kt-rij kt-tkop" role="row"><span role="columnheader">Dienst</span><span role="columnheader">Bij ' + n + " per maand</span></div>"
    + lijst.map(function (d) {
      var k = ktBvKosten(d, n), prijs = [];
      if (d.vast) prijs.push(ktEuro(d.vast) + " per maand" + (d.inbegrepen ? " met " + d.inbegrepen + " betalingen erin" : ""));
      if (d.per) prijs.push(ktEuro(d.per) + " per betaling" + (d.inbegrepen ? " daarna" : ""));
      if (d.extra) prijs.push(d.extra);
      return '<div class="kt-rij' + (d.gekozen ? " kt-bv-gekozen" : "") + '" role="row"><span role="cell"><b>' + kbH(d.naam) + "</b>"
        + (d.gekozen ? ' <span class="kt-stand kt-klaar">Gekozen</span>' : "")
        + '<span class="kt-noot">' + kbH(prijs.join(", ")) + "</span>"
        + '<span class="kt-bv-waarom">' + kbT(d.waarom || "") + "</span></span>"
        + '<span role="cell"><b>' + (k == null ? kbH(d.rechts || "–") : ktEuro(k) + (d.extra ? " +" : "")) + "</b></span></div>";
    }).join("") + "</div>";
}
function ktBetaalVergelijking(n) {
  var B = (KAART.lasten || {}).betaaldiensten;
  if (!B || !(B.diensten || []).length) return "";
  return '<details class="kt-bv-vak"' + (KB.ktBvOpen ? " open" : "") + ">"
    + '<summary><span class="kt-bv-kop">' + ktIcoon("betalen", 28) + '<span><b>' + kbH(B.titel) + "</b><span>" + kbH(B.kort) + '</span></span></span><span class="kt-bv-open" aria-hidden="true"></span></summary>'
    + '<p class="intro">' + kbT(B.intro) + "</p>" + ktBvTabel(n)
    + (B.voet ? '<p class="status">' + kbH(B.voet) + "</p>" : "") + "</details>";
}
document.addEventListener("toggle", function (e) {
  if (e.target && e.target.classList && e.target.classList.contains("kt-bv-vak")) KB.ktBvOpen = e.target.open;
}, true);
function ktLasten() {
  var L = KAART.lasten || {}, n = KB.ktAantal == null ? 60 : KB.ktAantal, max = L.schaal || 80;
  var h = '<div class="kt-pijlers">' + (L.pijlers || []).map(function (p) {
    return '<div class="kt-pijler"><b>' + kbH(p[0]) + "</b><span>" + kbT(p[1]) + "</span></div>";
  }).join("") + "</div>";
  h += '<div class="kt-twee"><div><h4>Vaste lasten per onderdeel</h4><div class="kt-tabel" role="table" aria-label="Vaste lasten per onderdeel">'
    + '<div class="kt-rij kt-tkop" role="row"><span role="columnheader">Onderdeel</span><span role="columnheader">Per maand</span></div>'
    + (L.rijen || []).map(function (r) {
      return '<div class="kt-rij" role="row"><span role="cell">' + kbH(r[0]) + ' <span class="kt-dienst">· ' + kbH(r[1]) + "</span>"
        + (r[3] ? '<span class="kt-noot">' + kbH(r[3]) + "</span>" : "") + "</span>"
        + '<span role="cell"><b>' + kbH(r[2]) + "</b></span></div>";
    }).join("") + "</div></div>";
  h += '<div><h4>Vergeleken met losse apps</h4><div class="kt-staven">' + (L.vergelijking || []).map(function (v) {
    var van = Math.max(v[1] / max * 100, 0), breed = Math.max((v[2] - v[1]) / max * 100, 2);
    return '<div class="kt-staaf"><span class="kt-staaf-naam">' + kbH(v[0]) + "</span>"
      + '<span class="kt-staaf-baan" aria-hidden="true"><span class="' + (v[3] ? "eigen" : "") + '" style="left:' + van.toFixed(1) + "%;width:" + breed.toFixed(1) + '%"></span></span>'
      + '<span class="kt-staaf-getal">' + (v[1] === v[2] ? "± € " + v[1] : "€ " + v[1] + " tot " + v[2]) + "</span></div>";
  }).join("") + '<p class="kt-schaal" aria-hidden="true"><span>€ 0</span><span>€ ' + max / 2 + "</span><span>€ " + max + "</span></p></div>";
  h += '<div class="kt-rekenen"><label for="kt-aantal"><b>Reken zelf</b> Hoeveel betalingen verwacht je per maand? <span id="kt-aantal-getal">' + n + "</span></label>"
    + '<input id="kt-aantal" type="range" min="0" max="200" step="5" value="' + n + '">'
    + '<p id="kt-uitkomst" aria-live="polite">' + ktReken(n) + "</p></div></div></div>";
  h += ktBetaalVergelijking(n);
  if (L.voet) h += '<p class="status">' + kbH(L.voet) + "</p>";
  return h;
}

function ktBlad() {
  if (typeof KAART === "undefined") return '<p class="leeg">Er is nog geen kaart.</p>';
  var h = "<h2>Zo werkt je site</h2>" + '<p class="intro">' + kbT(KAART.intro) + "</p>";
  h += '<section class="kt-vak"><h3><span class="kt-nr">1</span>Van bezoeker tot jouw klantenbestand</h3><div class="kt-keten">';
  (KAART.keten || []).forEach(function (o, n) { if (n) h += ktPijl(o.terug); h += ktOnderdeel(o, "keten"); });
  h += '</div><div class="kt-naast">' + (KAART.naast || []).map(function (o) { return ktOnderdeel(o, "naast"); }).join("") + "</div>" + ktUitleg() + "</section>";
  h += '<section class="kt-vak"><h3><span class="kt-nr">2</span>Stap voor stap</h3>' + ktMijlpalen() + "</section>";
  h += '<section class="kt-vak"><h3><span class="kt-nr">3</span>Wat is van jou</h3><p>Alle accounts staan <b>op jouw naam</b>. Daarmee blijft je zaak van jou, ook als je ooit met iemand anders verder wilt.</p>' + ktAccounts() + "</section>";
  h += '<section class="kt-vak"><h3><span class="kt-nr">4</span>Zo houden we je vaste lasten laag</h3>' + ktLasten() + "</section>";
  h += '<div class="kt-slot"><div class="kt-donker"><h3>Waar we naartoe werken</h3><ul>' + (KAART.doel || []).map(function (x) { return "<li>" + kbT(x) + "</li>"; }).join("") + "</ul></div>"
    + '<div class="kaart"><h3>Goed om te weten</h3><ul>' + (KAART.weten || []).map(function (x) { return "<li>" + kbT(x) + "</li>"; }).join("") + "</ul></div></div>";
  if (KAART.versie) h += '<p class="status">Bijgewerkt op ' + kbDatum(KAART.versie) + "</p>";
  return h;
}

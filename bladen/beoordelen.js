/* Blad Beoordelen. De inhoud staat in gegevens/beoordelen.js (BEOORDELEN). Voorvoegsel: bo.
   Elk onderdeel heeft een versie. Wijzigt de inhoud na een oordeel, verhoog dan de versie:
   het onderdeel staat dan opnieuw ter beoordeling, en dat staat erbij. */
var BO = { net: {} };
var BO_OORDELEN = [["akkoord", "Akkoord"], ["bijgesteld", "Akkoord met aanpassing"], ["afgekeurd", "Niet akkoord"]];

function boAlle() {
  var a = [];
  ((typeof BEOORDELEN !== "undefined" && BEOORDELEN.stapels) || []).forEach(function (s) {
    (s.items || []).forEach(function (i) { a.push(i); });
  });
  return a;
}
function boVind(id) { var r = null; boAlle().forEach(function (i) { if (i.id === id) r = i; }); return r; }
/* 'open' (nog geen oordeel), 'opnieuw' (inhoud gewijzigd na het oordeel) of 'klaar'. */
function boStand(i) {
  var a = kbAntwoord("beoordelen", i.id);
  if (!a || !a.oordeel) return "open";
  return String((a.waarde || {}).versie || "") === String(i.versie || "") ? "klaar" : "opnieuw";
}
function boOpen() { return boAlle().filter(function (i) { return boStand(i) !== "klaar"; }); }
KB_ACTIES["bo-oordeel"] = function (el) {
  var id = el.getAttribute("data-id"), i = boVind(id), o = el.getAttribute("data-oordeel"); if (!i) return;
  var veld = document.querySelector('[data-concept="beoordelen|' + id + '"]'), tekst = veld ? veld.value.trim() : "";
  if (o !== "akkoord" && !tekst) { BO.mist = id; kbTeken(); return; }
  BO.mist = ""; BO.net[id] = true;
  kbBewaar("beoordelen", id, { oordeel: o, antwoord: tekst, waarde: { versie: String(i.versie || "") } }, i.titel);
};
KB_ACTIES["bo-filter"] = function (el) { KB.filter.beoordelen = el.getAttribute("data-filter"); BO.net = {}; kbTeken(); };

function boItem(i) {
  var a = kbAntwoord("beoordelen", i.id), sleutel = "beoordelen|" + i.id, stand = boStand(i);
  var kan = kbKanOpslaan() && !KB.bewaar, uit = kan ? "" : " disabled";
  var tekst = KB.concept[sleutel] != null ? KB.concept[sleutel] : (stand === "klaar" && a && a.antwoord) || "";
  var h = '<article class="kaart item" id="' + kbH(i.id) + '">'
    + (stand === "opnieuw" ? '<p class="vervolg">Gewijzigd na ' + kbU("je", "uw") + " oordeel van " + kbDatum(a.bijgewerkt_op) + ". Staat opnieuw ter beoordeling.</p>" : "")
    + "<h3>" + kbH(i.titel) + "</h3>"
    + (i.gewijzigd ? '<p class="bij"><b>Wat is er veranderd</b> ' + kbT(i.gewijzigd) + "</p>" : "")
    + '<div class="inhoud"><p>' + kbT(i.inhoud || "") + "</p></div>"
    + (i.link ? '<p><a class="knop voorbeeld" href="' + kbH(i.link) + '" target="_blank" rel="noopener">Bekijk het voorbeeld</a> <span class="bij">opent in een nieuw tabblad</span></p>' : "")
    + '<label class="veld">Toelichting (nodig bij een aanpassing of bij niet akkoord)'
    + '<textarea rows="3" maxlength="4000" data-concept="' + kbH(sleutel) + '"' + (kbKanOpslaan() ? "" : " disabled") + ">" + kbH(tekst) + "</textarea></label>"
    + (BO.mist === i.id ? '<p class="fout">' + kbU("Schrijf erbij wat je anders wilt.", "Schrijf erbij wat u anders wilt.") + "</p>" : "")
    + '<div class="keuzes">';
  BO_OORDELEN.forEach(function (o) {
    h += '<button class="knop keuze' + (stand === "klaar" && a.oordeel === o[0] ? " gekozen" : "") + '" data-actie="bo-oordeel" data-id="' + kbH(i.id) + '" data-oordeel="' + o[0] + '"' + uit + ">" + o[1] + "</button>";
  });
  h += "</div>" + kbOpslagFout(sleutel)
    + '<p class="status">' + (stand === "opnieuw" ? "" : kbStatusLabel(kbStatus("beoordelen", i.id))) + "</p></article>";
  return h;
}
function boBlad() {
  var f = KB.filter.beoordelen || "open", alle = boAlle(), nOpen = boOpen().length;
  var h = "<h2>Beoordelen</h2><p class=\"intro\">"
    + kbU("Hier staat werk dat op je akkoord wacht. Er gaat niets door zonder jouw akkoord.",
          "Hier staat werk dat op uw akkoord wacht. Er gaat niets door zonder uw akkoord.") + "</p>";
  h += '<div class="filter">' + [["open", "Te beoordelen (" + nOpen + ")"], ["klaar", "Beoordeeld (" + (alle.length - nOpen) + ")"], ["alles", "Alles (" + alle.length + ")"]].map(function (x) {
    return '<button class="chip' + (f === x[0] ? " nu" : "") + '" data-actie="bo-filter" data-filter="' + x[0] + '">' + x[1] + "</button>";
  }).join("") + "</div>";
  var getoond = 0;
  ((typeof BEOORDELEN !== "undefined" && BEOORDELEN.stapels) || []).forEach(function (s) {
    var lijst = (s.items || []).filter(function (i) {
      var klaar = boStand(i) === "klaar";
      return f === "alles" || (f === "open" ? (!klaar || BO.net[i.id]) : klaar);
    });
    if (!lijst.length) return;
    getoond += lijst.length;
    h += '<section class="thema"><h3 class="thema-kop">' + kbH(s.titel) + "</h3>" + (s.uitleg ? '<p class="intro">' + kbT(s.uitleg) + "</p>" : "")
      + lijst.map(boItem).join("") + "</section>";
  });
  if (!getoond) h += '<p class="leeg">' + (f === "open" ? "Er wacht niets op een oordeel." : "Hier staat nog niets.") + "</p>";
  return h;
}

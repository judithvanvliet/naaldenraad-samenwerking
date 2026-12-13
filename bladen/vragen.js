/* Blad Vragen. De inhoud staat in gegevens/vragen.js (VRAGEN). Voorvoegsel: vr. */
var VR = { net: {}, sort: "onderwerp" };   /* net: in deze sessie beantwoord; blijft zichtbaar tot een ander filter.
                                            sort: onderwerp, soort of datum. */

function vrAlle() {
  var a = [];
  ((typeof VRAGEN !== "undefined" && VRAGEN.themas) || []).forEach(function (t) {
    (t.vragen || []).forEach(function (v) { a.push(v); });
  });
  return a;
}
function vrBeantwoord(a) {
  return !!(a && (a.oordeel || (a.waarde && a.waarde.keuze) || (a.antwoord && a.antwoord.length)));
}
function vrOpen() { return vrAlle().filter(function (v) { return !vrBeantwoord(kbAntwoord("vragen", v.id)); }); }
function vrTerug() {
  return vrAlle().filter(function (v) { var s = kbStatus("vragen", v.id); return s && s.s === "vraag terug"; });
}
function vrVind(id) { var r = null; vrAlle().forEach(function (v) { if (v.id === id) r = v; }); return r; }
function vrTekst(id) {
  var veld = document.querySelector('[data-concept="vragen|' + id + '"]');
  return veld ? veld.value.trim() : "";
}
function vrSla(id, velden) {
  var v = vrVind(id); if (!v) return;
  VR.net[id] = true;
  kbBewaar("vragen", id, velden, v.vraag);
}
KB_ACTIES["vr-keuze"] = function (el) {
  var id = el.getAttribute("data-id");
  vrSla(id, { waarde: { keuze: el.getAttribute("data-keuze") }, antwoord: vrTekst(id) });
};
KB_ACTIES["vr-oordeel"] = function (el) {
  var id = el.getAttribute("data-id");
  vrSla(id, { oordeel: el.getAttribute("data-oordeel"), antwoord: vrTekst(id) });
};
KB_ACTIES["vr-bewaar"] = function (el) {
  var id = el.getAttribute("data-id") || (el.getAttribute("data-concept") || "").split("|")[1];
  var a = kbAntwoord("vragen", id) || {}, tekst = vrTekst(id);
  /* Niets opslaan als er niets is: een leeg antwoord is geen antwoord. */
  if (!tekst && !a.oordeel && !(a.waarde && a.waarde.keuze) && !a.antwoord) return;
  /* Niets veranderd: dan ook niets opslaan. */
  if (kbAntwoord("vragen", id) && tekst === (a.antwoord || "")) { delete KB.concept["vragen|" + id]; return; }
  vrSla(id, { oordeel: a.oordeel, waarde: a.waarde, antwoord: tekst });
};
KB_ACTIES["vr-filter"] = function (el) { KB.filter.vragen = el.getAttribute("data-filter"); VR.net = {}; kbTeken(); };
KB_ACTIES["vr-sort"] = function (el) { VR.sort = el.getAttribute("data-sort"); kbTeken(); };

/* Soort vraag, uit de vorm van de vraag zelf: een vervolgvraag, een vraag met knoppen of een open vraag. */
function vrSoort(v) {
  if (v.vervolgOp) return "vervolg";
  return (v.keuzes || []).length ? "keuze" : "open";
}
var VR_SOORTEN = [["keuze", "Vragen met keuzes"], ["open", "Open vragen"], ["vervolg", "Vervolgvragen"]];
function vrThemaVan(id) {
  var r = null;
  ((typeof VRAGEN !== "undefined" && VRAGEN.themas) || []).forEach(function (t) {
    (t.vragen || []).forEach(function (v) { if (v.id === id) r = t; });
  });
  return r;
}
/* Moment van beantwoorden: het laatste opgeslagen antwoord. Zonder antwoord: null. */
function vrWanneer(v) {
  var a = kbAntwoord("vragen", v.id);
  return vrBeantwoord(a) && a.bijgewerkt_op ? a.bijgewerkt_op : null;
}

function vrVraag(v) {
  var a = kbAntwoord("vragen", v.id), sleutel = "vragen|" + v.id, kan = kbKanOpslaan() && !KB.bewaar;
  var keuze = a && a.waarde ? a.waarde.keuze : null;
  var tekst = KB.concept[sleutel] != null ? KB.concept[sleutel] : (a && a.antwoord) || "";
  var uit = kan ? "" : " disabled";
  var h = '<article class="kaart vraag" id="' + kbH(v.id) + '">';
  if (v.vervolgOp) {
    var eerder = kbAntwoord("vragen", v.vervolgOp);
    var zei = eerder ? [(eerder.waarde || {}).keuze, eerder.antwoord].filter(Boolean).join(" · ") : "";
    h += '<p class="vervolg">Vervolg op ' + kbU("je", "uw") + " antwoord"
      + (eerder ? " van " + kbDatum(eerder.bijgewerkt_op) : "") + "</p>"
      + (zei ? '<blockquote class="eerder">' + kbH(zei) + "</blockquote>" : "");
  }
  if (VR.sort !== "onderwerp") {
    var th = vrThemaVan(v.id), op = vrWanneer(v);
    h += '<p class="vervolg">' + kbH(th ? th.titel : "")
      + (op ? " · beantwoord op " + kbDatum(op) : " · nog niet beantwoord") + "</p>";
  }
  h += "<h3>" + kbT(v.vraag) + "</h3>";
  if (v.weten) h += '<p class="bij"><b>Wat we nu weten</b> ' + kbT(v.weten) + "</p>";
  if (v.waarom) h += '<p class="bij"><b>Waarvoor we dit vragen</b> ' + kbT(v.waarom) + "</p>";
  h += '<div class="keuzes">';
  (v.keuzes || []).forEach(function (k) {
    h += '<button class="knop keuze' + (keuze === k ? " gekozen" : "") + '" data-actie="vr-keuze" data-id="' + kbH(v.id) + '" data-keuze="' + kbH(k) + '"' + uit + ">" + kbH(k) + "</button>";
  });
  [["weet niet", "Weet ik niet"], ["overslaan", "Overslaan"]].forEach(function (o) {
    h += '<button class="knop licht' + (a && a.oordeel === o[0] ? " gekozen" : "") + '" data-actie="vr-oordeel" data-id="' + kbH(v.id) + '" data-oordeel="' + o[0] + '"' + uit + ">" + o[1] + "</button>";
  });
  h += "</div>";
  if (v.open !== false) {
    h += '<label class="veld">' + ((v.keuzes || []).length ? "Toelichting (mag leeg blijven)" : kbU("Je antwoord", "Uw antwoord"))
      + '<textarea rows="3" maxlength="4000" data-concept="' + kbH(sleutel) + '"' + (kbKanOpslaan() ? "" : " disabled") + ">" + kbH(tekst) + "</textarea></label>"
      + '<button class="knop" data-actie="vr-bewaar" data-id="' + kbH(v.id) + '"' + uit + ">" + (KB.bewaar === sleutel ? "Bezig…" : "Opslaan") + "</button>";
  }
  h += kbOpslagFout(sleutel) + '<p class="status">' + kbStatusLabel(kbStatus("vragen", v.id)) + "</p></article>";
  return h;
}
function vrBlad() {
  var f = KB.filter.vragen || "open", alle = vrAlle(), nOpen = vrOpen().length;
  var h = "<h2>Vragen</h2><p class=\"intro\">"
    + kbU("Hier staan de vragen waar alleen jij het antwoord op weet. Een keuze wordt meteen opgeslagen. Tekst wordt opgeslagen als je het veld verlaat of op Opslaan klikt. Je kunt je antwoord later nog wijzigen.",
          "Hier staan de vragen waar alleen u het antwoord op weet. Een keuze wordt meteen opgeslagen. Tekst wordt opgeslagen als u het veld verlaat of op Opslaan klikt. U kunt uw antwoord later nog wijzigen.") + "</p>";
  h += '<div class="filter">' + [["open", "Open (" + nOpen + ")"], ["beantwoord", "Beantwoord (" + (alle.length - nOpen) + ")"], ["alles", "Alles (" + alle.length + ")"]].map(function (x) {
    return '<button class="chip' + (f === x[0] ? " nu" : "") + '" data-actie="vr-filter" data-filter="' + x[0] + '">' + x[1] + "</button>";
  }).join("") + "</div>";
  h += '<div class="filter" aria-label="Sorteren"><span class="sort-label">Sorteren:</span>'
    + [["onderwerp", "Per onderwerp"], ["soort", "Per soort vraag"], ["datum", "Wanneer beantwoord"]].map(function (x) {
      return '<button class="chip' + (VR.sort === x[0] ? " nu" : "") + '" data-actie="vr-sort" data-sort="' + x[0] + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  var getoond = 0;
  function past(v) {
    var b = vrBeantwoord(kbAntwoord("vragen", v.id));
    return f === "alles" || (f === "open" ? (!b || VR.net[v.id]) : b);
  }
  function groep(titel, uitleg, lijst) {
    if (!lijst.length) return;
    getoond += lijst.length;
    h += '<section class="thema">' + (titel ? '<h3 class="thema-kop">' + kbH(titel) + "</h3>" : "")
      + (uitleg ? '<p class="intro">' + kbT(uitleg) + "</p>" : "") + lijst.map(vrVraag).join("") + "</section>";
  }
  if (VR.sort === "soort") {
    VR_SOORTEN.forEach(function (s) {
      groep(s[1], "", vrAlle().filter(function (v) { return vrSoort(v) === s[0] && past(v); }));
    });
  } else if (VR.sort === "datum") {
    /* Nieuwste antwoord bovenaan; vragen zonder antwoord onderaan, in hun gewone volgorde. */
    var lijst = vrAlle().filter(past), volg = {};
    lijst.forEach(function (v, i) { volg[v.id] = i; });
    lijst.sort(function (x, y) {
      var a = vrWanneer(x), b = vrWanneer(y);
      if (a && b) return new Date(b) - new Date(a);
      if (a) return -1;
      if (b) return 1;
      return volg[x.id] - volg[y.id];
    });
    groep("", "", lijst);
  } else {
    ((typeof VRAGEN !== "undefined" && VRAGEN.themas) || []).forEach(function (t) {
      groep(t.titel, t.uitleg, (t.vragen || []).filter(past));
    });
  }
  if (!getoond) h += '<p class="leeg">' + (f === "open" ? "Er staan geen vragen open." : "Hier staat nog niets.") + "</p>";
  return h;
}

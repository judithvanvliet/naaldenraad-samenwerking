/* Blad Stappenplan, met drie tabbladen: Overzicht, Stappen en afvinken, Uitleg.
   De inhoud staat in gegevens/stappenplan.js (STAPPENPLAN). Voorvoegsel: sp.
   Afvinken wordt bewaard in de opslag (tabel kb_stappen). Bestaat de tabel nog niet,
   dan is het blad alleen-lezen en staat dat erbij. */
function spAlle() {
  var a = [];
  ((typeof STAPPENPLAN !== "undefined" && STAPPENPLAN.groepen) || []).forEach(function (g) {
    (g.items || []).forEach(function (s) { a.push(s); });
  });
  return a;
}
function spAf(s) { return !!(KB.stappen[s.id] || {}).gedaan; }
/* [afgevinkt, totaal] van de stappen die af te vinken zijn (doorlopende stappen tellen niet mee). */
function spTel(lijst) {
  var t = lijst.filter(function (s) { return !s.doorlopend; });
  return [t.filter(spAf).length, t.length];
}
function spOpenVoorKlant() {
  return spAlle().filter(function (s) { return !s.doorlopend && s.wie === "klant" && !spAf(s); });
}
function spRol(w) { return (INSTELLINGEN.rollen || {})[w] || w; }
KB_ACTIES["sp-vink"] = function (el) {
  var id = el.getAttribute("data-id");
  /* alleen bekende stappen; de database controleert het id en het account nog een keer */
  var bekend = spAlle().some(function (s) { return s.id === id && !s.doorlopend; });
  if (bekend) kbVink(id, el.getAttribute("data-aan") === "1");
};

function spBalk(af, tot) {
  var p = tot ? Math.round(af / tot * 100) : 0;
  return '<div class="balk" role="img" aria-label="' + af + " van " + tot + ' stappen gedaan"><span style="width:' + p + '%"></span></div>'
    + '<p class="balk-tekst">' + af + " van " + tot + " stappen gedaan</p>";
}
function spStap(s) {
  var af = spAf(s), st = KB.stappen[s.id], sleutel = "stap|" + s.id;
  /* Een stap van de bouwer vinkt de bouwer af, niet de klant. */
  var kan = kbKanOpslaan() && KB.stappenTabel && !KB.bewaar && !(s.wie === "wij" && KB.rol !== "beheer");
  var h = '<li class="stap' + (af ? " af" : "") + '" id="' + kbH(s.id) + '">';
  if (s.doorlopend) h += '<span class="vink doorlopend" aria-hidden="true">∞</span>';
  else h += '<button class="vink" role="checkbox" aria-checked="' + (af ? "true" : "false") + '" aria-label="' + kbH(s.titel) + '" data-actie="sp-vink" data-id="' + kbH(s.id) + '" data-aan="' + (af ? "0" : "1") + '"' + (kan ? "" : " disabled") + ">" + (af ? "✓" : "") + "</button>";
  h += '<div class="stap-tekst"><p class="stap-kop"><b>' + kbT(s.titel) + '</b> <span class="rol rol-' + kbH(s.wie) + '">' + kbH(spRol(s.wie)) + "</span></p>";
  if (s.wat) h += '<p class="bij"><b>Wat</b> ' + kbT(s.wat) + "</p>";
  if (s.waarom) h += '<p class="bij"><b>Waarom</b> ' + kbT(s.waarom) + "</p>";
  if ((s.hoe || []).length) h += '<ol class="hoe">' + s.hoe.map(function (x) { return "<li>" + kbT(x) + "</li>"; }).join("") + "</ol>";
  if (s.doorlopend) h += '<p class="status">Loopt door. Niet af te vinken.</p>';
  if (st && st.op && !s.doorlopend) h += '<p class="status">' + (af ? "Afgevinkt" : "Teruggezet") + (st.door_naam ? " door " + kbH(st.door_naam) : "") + " op " + kbDatum(st.op) + "</p>";
  h += kbOpslagFout(sleutel) + "</div></li>";
  return h;
}
function spOverzicht() {
  var P = STAPPENPLAN, t = spTel(spAlle());
  var h = (P.kort ? '<p class="intro groot">' + kbT(P.kort) + "</p>" : "") + spBalk(t[0], t[1]);
  h += '<ol class="route">' + (P.groepen || []).map(function (g) {
    var gt = spTel(g.items || []);
    return '<li class="' + (gt[1] && gt[0] === gt[1] ? "af" : "") + '"><b>' + kbH(g.titel) + "</b><span>" + (gt[1] ? gt[0] + " van " + gt[1] : "loopt door") + "</span></li>";
  }).join("") + "</ol>";
  var wie = { klant: 0, wij: 0, samen: 0 };
  spAlle().forEach(function (s) { if (!s.doorlopend && !spAf(s) && wie[s.wie] != null) wie[s.wie]++; });
  h += '<h3>Wie doet wat</h3><ul class="wie-lijst">' + ["klant", "wij", "samen"].map(function (w) {
    return '<li><span class="rol rol-' + w + '">' + kbH(spRol(w)) + "</span> nog " + wie[w] + (wie[w] === 1 ? " stap" : " stappen") + "</li>";
  }).join("") + "</ul>";
  if ((P.blijft || []).length) h += "<h3>Wat blijft zoals het is</h3><ul>" + P.blijft.map(function (x) { return "<li>" + kbT(x) + "</li>"; }).join("") + "</ul>";
  return h;
}
function spLijst() {
  var h = "";
  if (!kbVoorbeeld() && !KB.stappenTabel) h += '<p class="melding">Afvinken kan nu niet: de stand van de stappen kon niet worden geladen. Lezen kan wel.</p>';
  (STAPPENPLAN.groepen || []).forEach(function (g) {
    var gt = spTel(g.items || []);
    h += '<section class="thema"><h3 class="thema-kop">' + kbH(g.titel) + (gt[1] ? ' <span class="tel">' + gt[0] + " van " + gt[1] + "</span>" : "") + "</h3>"
      + (g.uitleg ? '<p class="intro">' + kbT(g.uitleg) + "</p>" : "")
      + '<ul class="stappen">' + (g.items || []).map(spStap).join("") + "</ul></section>";
  });
  return h;
}
function spUitleg() {
  var P = STAPPENPLAN, h = "";
  if ((P.verandert || []).length) {
    h += '<h3>Wat verandert er</h3><div class="rijen">' + P.verandert.map(function (r) {
      return '<div class="rij"><h4>' + kbH(r[0]) + "</h4><p><b>Nu</b> " + kbT(r[1]) + "</p><p><b>Straks</b> " + kbT(r[2]) + "</p><p><b>Waarom</b> " + kbT(r[3]) + "</p></div>";
    }).join("") + "</div>";
  }
  if ((P.partijen || []).length) {
    h += '<h3>Wie is wie</h3><div class="rijen">' + P.partijen.map(function (r) {
      return '<div class="rij"><h4>' + kbH(r[0]) + "</h4><p>" + kbT(r[1]) + "</p>" + (r[2] ? "<p>" + kbT(r[2]) + "</p>" : "") + "</div>";
    }).join("") + "</div>";
  }
  var t = INSTELLINGEN.termen || [];
  if (t.length) h += '<h3>Woorden die we gebruiken</h3><dl class="termen">' + t.map(function (x) { return "<dt>" + kbH(x[0]) + "</dt><dd>" + kbH(x[1]) + "</dd>"; }).join("") + "</dl>";
  if (P.later) h += '<p class="intro">' + kbT(P.later) + "</p>";
  return h;
}
function spBlad() {
  if (typeof STAPPENPLAN === "undefined") return '<p class="leeg">Er is nog geen stappenplan.</p>';
  var tab = KB.tab.stappenplan || "overzicht";
  var h = "<h2>" + kbH(STAPPENPLAN.titel || "Stappenplan") + "</h2>"
    + '<div class="tabs" role="tablist">' + [["overzicht", "Overzicht"], ["stappen", "Stappen en afvinken"], ["uitleg", "Uitleg"]].map(function (x) {
      return '<button role="tab" aria-selected="' + (tab === x[0] ? "true" : "false") + '" class="tab' + (tab === x[0] ? " nu" : "") + '" data-actie="tab" data-blad="stappenplan" data-tab="' + x[0] + '">' + x[1] + "</button>";
    }).join("") + "</div>";
  h += tab === "stappen" ? spLijst() : tab === "uitleg" ? spUitleg() : spOverzicht();
  if (STAPPENPLAN.versie) h += '<p class="status">Bijgewerkt op ' + kbDatum(STAPPENPLAN.versie) + "</p>";
  return h;
}

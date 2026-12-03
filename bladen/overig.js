/* Bladen Overzicht (ov), Afstemming (af) en Wijzigingen (wj). Op het Overzicht staat ook het vrije
   berichtveld (aan of uit in instellingen.js).
   Afstemming en Wijzigingen zijn alleen-lezen; hun inhoud staat in gegevens/. */

/* ---------- Overzicht: wat wacht er op de klant, hoe ver zijn we, wat is er veranderd ---------- */
function ovTegel(aantal, tekst, blad, leeg) {
  return '<a class="tegel' + (aantal ? " actie" : "") + '" href="#/' + blad + '"><span class="getal">' + aantal + "</span><span>" + (aantal ? tekst : leeg) + "</span></a>";
}
function ovBlad() {
  var h = "<h2>Overzicht</h2>", wacht = "";
  if (kbBladAan("vragen")) {
    var nv = vrOpen().length;
    wacht += ovTegel(nv, nv === 1 ? "vraag staat open" : "vragen staan open", "vragen", "geen open vragen");
  }
  if (kbBladAan("beoordelen")) { var nb = boOpen().length; wacht += ovTegel(nb, nb === 1 ? "onderdeel te beoordelen" : "onderdelen te beoordelen", "beoordelen", "niets te beoordelen"); }
  if (kbBladAan("stappenplan") && typeof STAPPENPLAN !== "undefined") { var ns = spOpenVoorKlant().length; wacht += ovTegel(ns, (ns === 1 ? "stap voor " : "stappen voor ") + kbU("jou", "u"), "stappenplan", kbU("geen stappen voor jou", "geen stappen voor u")); }
  h += "<h3>" + kbU("Dit wacht op jou", "Dit wacht op u") + '</h3><div class="tegels">' + wacht + "</div>";
  /* Werk met een voorbeeldlink staat ook hier, zodat de klant het voorbeeld meteen kan openen. */
  if (kbBladAan("beoordelen")) {
    var mv = boOpen().filter(function (i) { return i.link; });
    if (mv.length) h += "<h3>Voorbeeld bekijken</h3>" + mv.map(function (i) {
      return '<p><a class="knop voorbeeld" href="' + kbH(i.link) + '" target="_blank" rel="noopener">' + kbH(i.titel) + '</a> <a href="#/beoordelen">Geef ' + kbU("je", "uw") + " oordeel op Beoordelen</a></p>";
    }).join("");
  }
  if (kbBladAan("stappenplan") && typeof STAPPENPLAN !== "undefined") {
    var t = spTel(spAlle());
    h += "<h3>Hoe ver zijn we</h3>" + spBalk(t[0], t[1]) + '<p><a href="#/stappenplan">Bekijk alle stappen</a></p>';
  }
  h += ovBerichten();
  if (kbBladAan("wijzigingen") && typeof WIJZIGINGEN !== "undefined" && WIJZIGINGEN.length) {
    h += "<h3>Laatst veranderd</h3>" + wjLijst(WIJZIGINGEN.slice(-3)) + '<p><a href="#/wijzigingen">Alle wijzigingen</a></p>';
  }
  return h;
}

/* ---------- Vrij bericht: iets melden of vragen buiten de vragenlijst om ----------
   Een bericht is een rij in kb_antwoorden met lijst "berichten" en een eigen id per bericht.
   Het komt op de werklijst van de bouwer; de terugkoppeling staat eronder, net als bij een antwoord. */
var OV_BERICHT = "berichten|nieuw";
/* Alleen aan als het er letterlijk staat: een repo zonder de instelling of zonder 0002 toont het veld niet. */
function ovBerichtAan() { return INSTELLINGEN.berichten === true; }
/* Nieuwste beweging bovenaan: een ouder bericht dat net een antwoord kreeg, komt weer in beeld. */
function ovBerichtBeweging(b) {
  var v = KB.verw["berichten|" + b.vraag_id];
  return v && v.verwerkt_op && v.verwerkt_op > b.bijgewerkt_op ? v.verwerkt_op : b.bijgewerkt_op;
}
function ovBerichtLijst() {
  return Object.keys(KB.ant).filter(function (k) { return k.indexOf("berichten|") === 0; }).map(function (k) { return KB.ant[k]; })
    .sort(function (a, b) { return ovBerichtBeweging(a) < ovBerichtBeweging(b) ? 1 : -1; });
}
function ovBerichtKlaar(soort) {
  KB.melding[OV_BERICHT] = soort;
  if (soort === "verstuurd") { delete KB.concept[OV_BERICHT]; KB.ovBericht = null; kbConceptBewaar(); }
  kbTeken();
  /* De melding krijgt de focus, zodat toetsenbord en schermlezer daar verdergaan. */
  var m = document.querySelector('[data-melding="' + OV_BERICHT + '"]'); if (m) m.focus();
}
KB_ACTIES["ov-bericht"] = function () {
  var tekst = String(KB.concept[OV_BERICHT] || "").trim();
  if (!kbKanOpslaan() || KB.bewaar) return;
  if (!tekst) { ovBerichtKlaar("leeg"); return; }
  /* Eigen id per bericht: tijdstip tot op de milliseconde plus willekeurige tekens. Het id hoort bij
     deze tekst van dit account: wie na een weggevallen verbinding dezelfde tekst opnieuw verstuurt,
     krijgt er geen tweede bericht bij. Een gewijzigde tekst is een nieuw bericht met een nieuw id,
     want een verstuurd bericht staat vast. */
  var wie = KB.gebruiker ? KB.gebruiker.id : "";
  if (!KB.ovBericht || KB.ovBericht.tekst !== tekst || KB.ovBericht.wie !== wie) {
    KB.ovBericht = { wie: wie, tekst: tekst, id: "b-" + new Date().toISOString().replace(/[^0-9]/g, "") + "-" + (Math.random().toString(36) + "0000").slice(2, 6) };
  }
  var id = KB.ovBericht.id, sleutel = "berichten|" + id, afgerond = false, wacht;
  delete KB.melding[OV_BERICHT];
  /* Mislukt, te lang onderweg, of aangekomen terwijl het antwoord wegviel? Kijk of het bericht er staat. */
  function terugkijken() {
    if (afgerond) return; afgerond = true; clearTimeout(wacht);
    KB.sb.from("kb_antwoorden").select("lijst,vraag_id,oordeel,antwoord,waarde,bijgewerkt_op")
      .eq("klant", INSTELLINGEN.klant).eq("lijst", "berichten").eq("vraag_id", id).then(function (r) {
        var rij = !r.error && (r.data || [])[0];
        if (rij) { KB.ant[sleutel] = rij; KB.opslagFout = ""; }
        ovBerichtKlaar(rij && rij.antwoord === tekst ? "verstuurd" : "fout");
      }, function () { ovBerichtKlaar("fout"); });
  }
  /* Blijft het verzoek hangen, dan komt het veld na een tijd weer vrij. Komt het antwoord daarna
     alsnog, dan telt het bericht gewoon als verstuurd. */
  wacht = setTimeout(function () { if (KB.bewaar === sleutel) { KB.bewaar = ""; terugkijken(); } }, KB.ovWacht || 20000);
  kbBewaar("berichten", id, { antwoord: tekst }, "Bericht", function (gelukt) {
    if (!gelukt) { terugkijken(); return; }
    afgerond = true; clearTimeout(wacht);
    setTimeout(function () {
      /* Typte de klant intussen iets anders, dan blijft die nieuwe tekst staan. */
      var nu = KB.concept[OV_BERICHT];
      if (nu == null || String(nu).trim() === tekst) ovBerichtKlaar("verstuurd"); else kbTeken();
    }, 0);
  });
};
/* De terugkoppeling op een bericht heeft eigen woorden: een bericht wordt gelezen en beantwoord,
   niet "verwerkt". De notitie van de bouwer is het antwoord en staat er als antwoord onder. */
function ovBerichtStatus(b) {
  var st = kbStatus("berichten", b.vraag_id); if (!st) return "";
  var d = st.op ? kbDatum(st.op) : "", label;
  /* Stuurde de klant na onze vraag een nieuw bericht, dan staat de vraag niet meer open. */
  var daarna = st.s === "vraag terug" && ovBerichtLijst().some(function (x) { return st.op && x.bijgewerkt_op > st.op; });
  if (st.s === "onbekend") label = '<span class="st st-nieuw">Verstuurd</span>';
  else if (st.s === "nieuw") label = '<span class="st st-nieuw">Verstuurd · nog niet door ons gelezen</span>';
  else if (st.s === "gezien") label = '<span class="st st-gezien">Gelezen op ' + d + "</span>";
  else if (st.s === "vraag terug" && daarna) label = '<span class="st st-gezien">We hadden een vraag · ' + d + " · " + kbU("je stuurde daarna een nieuw bericht", "u stuurde daarna een nieuw bericht") + "</span>";
  else if (st.s === "vraag terug") label = '<span class="st st-terug">We hebben een vraag · ' + d + "</span>";
  else label = '<span class="st st-verwerkt">Beantwoord op ' + d + "</span>";
  return label + (st.n ? '<span class="bericht-antwoord st-notitie">' + kbH(st.n) + "</span>" : "")
    + (st.s === "vraag terug" && !daarna ? '<span class="st-notitie">Antwoord met een nieuw bericht hierboven.</span>' : "");
}
function ovBerichten() {
  if (!ovBerichtAan()) return "";
  var kan = kbKanOpslaan(), bezig = KB.bewaar.indexOf("berichten|") === 0, lijst = ovBerichtLijst(), m = KB.melding[OV_BERICHT] || "";
  var h = "<h3>Iets melden of vragen</h3><p class=\"intro\">"
    + kbU("Wil je iets melden of vragen? Schrijf het hier. Wij lezen berichten niet meteen: we zien ze als we voor je aan het werk zijn. Heeft het haast, bel of mail ons dan. Je krijgt geen mail als wij antwoorden; ons antwoord komt in deze lijst bij je bericht te staan. Zet hier geen wachtwoorden in.",
          "Wilt u iets melden of vragen? Schrijf het hier. Wij lezen berichten niet meteen: we zien ze als we voor u aan het werk zijn. Heeft het haast, bel of mail ons dan. U krijgt geen mail als wij antwoorden; ons antwoord komt in deze lijst bij uw bericht te staan. Zet hier geen wachtwoorden in.") + "</p>"
    + '<label class="veld">' + kbU("Je bericht", "Uw bericht")
    + '<textarea rows="3" maxlength="4000" data-concept="' + OV_BERICHT + '"' + (kan && !bezig ? "" : " disabled") + ">" + kbH(KB.concept[OV_BERICHT] || "") + "</textarea></label>"
    + '<button class="knop" data-actie="ov-bericht"' + (kan && !KB.bewaar ? "" : " disabled") + ">" + (bezig ? "Bezig…" : "Versturen") + "</button>"
    + (m === "fout" ? '<p class="fout" role="alert" data-melding="' + OV_BERICHT + '" tabindex="-1">' + kbU("Versturen is niet gelukt. Je tekst staat er nog, ook als je de pagina ververst. Probeer het opnieuw.", "Versturen is niet gelukt. Uw tekst staat er nog, ook als u de pagina ververst. Probeer het opnieuw.") + "</p>" : "")
    + (m === "leeg" ? '<p class="fout" role="alert" data-melding="' + OV_BERICHT + '" tabindex="-1">Schrijf eerst een bericht.</p>' : "")
    + (m === "verstuurd" ? '<p class="status" role="status" data-melding="' + OV_BERICHT + '" tabindex="-1">' + kbU("Je bericht is verstuurd. Het staat hieronder.", "Uw bericht is verstuurd. Het staat hieronder.") + "</p>" : "");
  if (lijst.length) {
    /* De vijf met de nieuwste beweging; de rest op verzoek, zodat het Overzicht kort blijft. */
    var alles = KB.ovBerichtenAlles || lijst.length <= 5, rest = lijst.length - 5;
    h += '<ul class="tijdlijn berichten">' + (alles ? lijst : lijst.slice(0, 5)).map(function (b) {
      return '<li><p class="datum">' + kbMoment(b.bijgewerkt_op) + '</p><p class="bericht">' + kbH(b.antwoord || "") + '</p><p class="status">' + ovBerichtStatus(b) + "</p></li>";
    }).join("") + "</ul>";
    if (!alles) h += '<p><button class="knop licht" data-actie="ov-berichten-alles">' + (rest === 1 ? "Toon ook het oudere bericht" : "Toon ook de " + rest + " oudere berichten") + "</button></p>";
  }
  return h;
}
KB_ACTIES["ov-berichten-alles"] = function () { KB.ovBerichtenAlles = true; kbTeken(); };

/* ---------- Afstemming: afspraken met datum en kanaal ---------- */
function afBlad() {
  var lijst = (typeof AFSTEMMING !== "undefined" ? AFSTEMMING : []).slice().sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  var h = "<h2>Afstemming</h2><p class=\"intro\">Wat we met elkaar hebben afgesproken, met de datum erbij. Nieuwste bovenaan.</p>";
  if (!lijst.length) return h + '<p class="leeg">Er staan nog geen afspraken.</p>';
  return h + '<ul class="tijdlijn">' + lijst.map(function (a) {
    return '<li><p class="datum">' + kbDatum(a.d) + (a.via ? " · " + kbH(a.via) : "") + "</p><p><b>" + kbT(a.o) + "</b></p><p>" + kbT(a.x) + "</p></li>";
  }).join("") + "</ul>";
}

/* ---------- Wijzigingen: logboek per versie, in gewone taal ---------- */
function wjLijst(regels) {
  return '<ul class="tijdlijn">' + regels.slice().reverse().map(function (w) {
    return '<li><p class="datum">' + kbDatum(w.d) + "</p><p><b>" + kbT(w.o) + "</b></p><p>" + kbT(w.x) + "</p>"
      + (w.v && w.v !== "deze versie" ? '<p class="versie">versie ' + kbH(w.v) + "</p>" : "") + "</li>";
  }).join("") + "</ul>";
}
function wjBlad() {
  var lijst = typeof WIJZIGINGEN !== "undefined" ? WIJZIGINGEN : [];
  var h = "<h2>Wijzigingen</h2><p class=\"intro\">Wat er per versie is veranderd. Nieuwste bovenaan.</p>";
  return h + (lijst.length ? wjLijst(lijst) : '<p class="leeg">Er zijn nog geen wijzigingen.</p>');
}

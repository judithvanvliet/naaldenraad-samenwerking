/* Kern van het beheer: inloggen, laden, opslaan, navigatie en gedeelde hulpjes.
   Elke functie hier begint met kb. De bladen hebben een eigen voorvoegsel (ov, vr, bo, af, wj, sp, ib, kt),
   zodat twee functies nooit dezelfde naam krijgen. tools/controleer.js loopt dat na.
   Geen geheimen in dit bestand; adres en publieke sleutel komen uit instellingen.js. */
var KB = {
  sb: null, gebruiker: null, naam: "", rol: "",
  ant: {}, verw: {}, stappen: {},
  geladen: false, bezig: false, fout: "", opslagFout: "", stappenTabel: true,
  bewaar: "",            /* sleutel van wat nu wordt opgeslagen */
  concept: {},           /* getypte tekst die nog niet is opgeslagen, per veld */
  filter: {},            /* filterstand per blad */
  tab: {},               /* tabblad per blad */
  melding: {},           /* melding bij een veld, per veld; verdwijnt bij typen en bij bladwissel */
  conceptVan: ""         /* het account dat de getypte tekst schreef */
};

var KB_BLADEN = [
  ["overzicht", "Overzicht"],
  ["kaart", "Zo werkt je site"],
  ["vragen", "Vragen"],
  ["beoordelen", "Beoordelen"],
  ["stappenplan", "Stappenplan"],
  ["inbeeld", "In beeld"],
  ["afstemming", "Afstemming"],
  ["wijzigingen", "Wijzigingen"]
];

/* ---------- hulpjes ---------- */
function kbH(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
/* Vaste teksten in de je-vorm of de u-vorm. */
function kbU(je, u) { return INSTELLINGEN.aanspreekvorm === "u" ? u : je; }
function kbDatum(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" }).format(new Date(iso));
  } catch (e) { return kbH(String(iso).slice(0, 10)); }
}
/* Datum met tijd, voor berichten: meer dan één per dag moet uit elkaar te houden zijn. */
function kbMoment(iso) {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" }).format(new Date(iso));
  } catch (e) { return kbH(String(iso).slice(0, 16)); }
}
/* Een onverstuurd bericht overleeft herladen en opnieuw inloggen: het staat in het geheugen van dit
   tabblad, met het account erbij. Versturen wist het. Logt daarna een ander account in, dan wordt
   alle getypte tekst gewist. Lukt bewaren niet (privévenster), dan werkt de rest gewoon. */
var KB_BEWAARD = "berichten|nieuw";
function kbConceptPlek() { return "kb-concept-" + INSTELLINGEN.klant; }
function kbConceptBewaar() {
  try {
    var t = KB.concept[KB_BEWAARD];
    if (t && KB.conceptVan) sessionStorage.setItem(kbConceptPlek(), JSON.stringify({ van: KB.conceptVan, tekst: t })); else sessionStorage.removeItem(kbConceptPlek());
  } catch (e) {}
}
function kbConceptTerug() {
  try { var b = JSON.parse(sessionStorage.getItem(kbConceptPlek()) || "null"); if (b && b.van && b.tekst) { KB.concept[KB_BEWAARD] = b.tekst; KB.conceptVan = b.van; } } catch (e) {}
}
function kbRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
var KB_TERM_RE = null;
/* Veilige tekst met uitleg bij vaktermen. Lege regel = nieuwe alinea. */
function kbT(tekst) {
  var t = INSTELLINGEN.termen || [], ruw = String(tekst == null ? "" : tekst), uit = "";
  if (t.length) {
    if (!KB_TERM_RE) {
      var namen = t.map(function (x) { return kbRegex(x[0]); }).sort(function (a, b) { return b.length - a.length; });
      KB_TERM_RE = new RegExp("(^|[^A-Za-z\\u00C0-\\u00FF0-9-])(" + namen.join("|") + ")(?![A-Za-z\\u00C0-\\u00FF0-9])", "gi");
    }
    /* Eerst de termen zoeken in de ruwe tekst, daarna elk stuk veilig maken. */
    var vanaf = 0, m;
    KB_TERM_RE.lastIndex = 0;
    while ((m = KB_TERM_RE.exec(ruw))) {
      var begin = m.index + m[1].length, term = m[2], u = "";
      t.forEach(function (x) { if (x[0].toLowerCase() === term.toLowerCase()) u = x[1]; });
      uit += kbH(ruw.slice(vanaf, begin)) + '<span class="term" tabindex="0" data-uitleg="' + kbH(u) + '">' + kbH(term) + "</span>";
      vanaf = begin + term.length;
      KB_TERM_RE.lastIndex = vanaf;
    }
    uit += kbH(ruw.slice(vanaf));
  } else uit = kbH(ruw);
  return uit.replace(/\n\n+/g, "<br><br>").replace(/\n/g, "<br>");
}
function kbBladAan(id) { return id === "overzicht" || !!(INSTELLINGEN.bladen || {})[id]; }
function kbBladNaam(id) {
  if (id === "stappenplan" && typeof STAPPENPLAN !== "undefined" && STAPPENPLAN.titel) return STAPPENPLAN.titel;
  var n = id; KB_BLADEN.forEach(function (b) { if (b[0] === id) n = b[1]; });
  return n;
}
function kbRoute() {
  var r = (location.hash || "").replace(/^#\/?/, "").split("/")[0];
  return kbBladAan(r) && KB_BLADEN.some(function (b) { return b[0] === r; }) ? r : "overzicht";
}
function kbVoorbeeld() { return !(INSTELLINGEN.opslag && INSTELLINGEN.opslag.url && INSTELLINGEN.opslag.sleutel); }
function kbKanOpslaan() { return !!(KB.sb && KB.gebruiker && KB.geladen && !KB.fout); }

/* ---------- inloggen en laden ---------- */
function kbStart() {
  /* Een uitnodiging of herstelmail komt binnen met een code achter het adres. */
  if (/type=(invite|recovery|signup)/.test(location.hash)) KB.kiesWw = true;
  kbConceptTerug();
  document.documentElement.style.setProperty("--steun", INSTELLINGEN.kleur || "#1f4f46");
  document.title = INSTELLINGEN.titel + " · " + INSTELLINGEN.naam;
  window.addEventListener("hashchange", function () { KB.melding = {}; kbTeken(); });
  document.addEventListener("click", kbKlik);
  document.addEventListener("input", kbInvoer);
  document.addEventListener("change", kbVerlaat);
  window.addEventListener("beforeunload", function (e) {
    /* Getypte tekst die nog niet is opgeslagen: vraag of de klant echt weg wil. Dat geldt ook voor een
       onverstuurd bericht: bij verversen blijft het staan, bij het sluiten van het tabblad niet, en de
       browser zegt niet welke van de twee het is. Liever een vraag te veel dan tekst kwijt. */
    if (Object.keys(KB.concept).some(function (k) { return k !== "mail" && KB.concept[k]; })) { e.preventDefault(); e.returnValue = ""; }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target && e.target.id === "kb-ww") kbLogin();
  });
  if (kbVoorbeeld()) { KB.geladen = true; kbTeken(); return; }
  if (typeof supabase === "undefined") { KB.fout = "De verbinding met de opslag kon niet worden geladen. Ververs de pagina."; kbTeken(); return; }
  KB.sb = supabase.createClient(INSTELLINGEN.opslag.url, INSTELLINGEN.opslag.sleutel, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "kb-" + INSTELLINGEN.klant }
  });
  KB.sb.auth.getSession().then(function (r) { kbNaLogin(r.data && r.data.session); });
  KB.sb.auth.onAuthStateChange(function (ev, sessie) {
    /* Via een uitnodiging of een herstelmail: eerst een wachtwoord kiezen. */
    if (ev === "PASSWORD_RECOVERY") { KB.kiesWw = true; if (sessie && !KB.gebruiker) kbNaLogin(sessie); else kbTeken(); }
    /* Getypte tekst blijft staan bij uitloggen of een verlopen sessie; kbNaLogin wist ze als er een ander account inlogt. */
    if (ev === "SIGNED_OUT") { KB.gebruiker = null; KB.ant = {}; KB.verw = {}; KB.stappen = {}; KB.geladen = false; KB.fout = ""; kbTeken(); }
  });
  kbTeken();
}
function kbLogin() {
  var m = document.getElementById("kb-mail"), w = document.getElementById("kb-ww");
  if (m) KB.concept.mail = m.value.trim();
  if (!m || !w || !m.value.trim() || !w.value) { KB.fout = "Vul e-mailadres en wachtwoord in."; kbTeken(); return; }
  KB.bezig = true; KB.fout = ""; kbTeken();
  KB.sb.auth.signInWithPassword({ email: m.value.trim(), password: w.value }).then(function (r) {
    KB.bezig = false;
    if (r.error) { KB.fout = "Inloggen is niet gelukt. Controleer e-mailadres en wachtwoord."; kbTeken(); return; }
    kbNaLogin(r.data.session);
  });
}
function kbUit() { if (KB.sb) KB.sb.auth.signOut(); }
/* Stuurt een mail met een link om een nieuw wachtwoord te kiezen. */
function kbVergeten() {
  var m = document.getElementById("kb-mail"), mail = m ? m.value.trim() : "";
  KB.concept.mail = mail;
  if (!mail) { KB.fout = kbU("Vul eerst je e-mailadres in.", "Vul eerst uw e-mailadres in."); kbTeken(); return; }
  KB.bezig = true; KB.fout = ""; kbTeken();
  KB.sb.auth.resetPasswordForEmail(mail, { redirectTo: location.origin + location.pathname }).then(function () {
    /* Altijd dezelfde melding: zo is niet te zien of een adres een account heeft. */
    KB.bezig = false; KB.bericht = "Als dit adres bij ons bekend is, komt er een mail met een link. Kijk ook bij ongewenste mail."; kbTeken();
  });
}
function kbNieuwWw() {
  var a = document.getElementById("kb-ww1"), b = document.getElementById("kb-ww2");
  if (!a || !b || a.value.length < 12) { KB.fout = "Kies een wachtwoord van minstens 12 tekens."; kbTeken(); return; }
  if (a.value !== b.value) { KB.fout = "De twee wachtwoorden zijn niet gelijk."; kbTeken(); return; }
  KB.bezig = true; KB.fout = ""; kbTeken();
  KB.sb.auth.updateUser({ password: a.value }).then(function (r) {
    KB.bezig = false;
    if (r.error) { KB.fout = "Het wachtwoord is niet opgeslagen. Vraag een nieuwe link aan en probeer het opnieuw."; kbTeken(); return; }
    KB.kiesWw = false; history.replaceState(null, "", location.pathname + "#/overzicht"); kbTeken();
  });
}
function kbNaLogin(sessie) {
  KB.gebruiker = sessie ? sessie.user : null;
  if (!KB.gebruiker) { kbTeken(); return; }
  /* Tekst die een ander account typte, is niet voor dit account. */
  if (KB.conceptVan && KB.conceptVan !== KB.gebruiker.id) { var mail = KB.concept.mail; KB.concept = {}; if (mail) KB.concept.mail = mail; KB.melding = {}; }
  KB.conceptVan = KB.gebruiker.id; kbConceptBewaar();
  KB.sb.from("kb_toegang").select("naam,rol").eq("user_id", KB.gebruiker.id).eq("klant", INSTELLINGEN.klant).maybeSingle().then(function (t) {
    if (t.error) { KB.fout = "Laden is niet gelukt. Controleer de verbinding en ververs de pagina."; KB.geladen = false; console.warn(t.error); kbTeken(); return; }
    if (!t.data) { KB.fout = "Dit account heeft geen toegang tot dit beheer."; KB.geladen = false; kbTeken(); return; }
    KB.naam = t.data.naam; KB.rol = t.data.rol; KB.fout = "";
    kbLaad();
  });
}
/* De opslag geeft maximaal 1.000 rijen per verzoek; daarom in blokken. */
function kbAlles(tabel, kolommen, volgorde) {
  var alle = [], stap = 1000;
  function blok(van) {
    return KB.sb.from(tabel).select(kolommen).eq("klant", INSTELLINGEN.klant).order(volgorde).range(van, van + stap - 1).then(function (r) {
      if (r.error) throw r.error;
      alle = alle.concat(r.data || []);
      if ((r.data || []).length === stap) return blok(van + stap);
      return alle;
    });
  }
  return blok(0);
}
function kbLaad() {
  KB.bezig = true; kbTeken();
  kbAlles("kb_antwoorden", "lijst,vraag_id,oordeel,antwoord,waarde,bijgewerkt_op", "vraag_id").then(function (rijen) {
    KB.ant = {}; rijen.forEach(function (a) { KB.ant[a.lijst + "|" + a.vraag_id] = a; });
    /* Terugkoppeling en stappen: mislukt het laden, dan werkt de rest gewoon door. */
    return kbAlles("kb_verwerkt", "lijst,vraag_id,versie,status,notitie,verwerkt_op", "vraag_id").then(function (v) {
      KB.verw = {}; v.forEach(function (x) { KB.verw[x.lijst + "|" + x.vraag_id] = x; }); KB.verwFout = false;
    }).catch(function (e) { console.warn("kb_verwerkt", e); KB.verw = {}; KB.verwFout = true; });
  }).then(function () {
    return kbAlles("kb_stappen", "stap_id,gedaan,door_naam,op", "stap_id").then(function (s) {
      KB.stappen = {}; s.forEach(function (x) { KB.stappen[x.stap_id] = x; }); KB.stappenTabel = true;
    }).catch(function (e) { console.warn("kb_stappen", e); KB.stappen = {}; KB.stappenTabel = false; });
  }).then(function () {
    KB.geladen = true; KB.bezig = false; kbTeken();
  }).catch(function (e) {
    KB.bezig = false; KB.fout = "Laden is niet gelukt. Ververs de pagina."; console.warn(e); kbTeken();
  });
}

/* ---------- opslaan ---------- */
function kbAntwoord(lijst, id) { return KB.ant[lijst + "|" + id] || null; }
/* Bewaart één antwoord, oordeel of bericht. velden: {oordeel, antwoord, waarde}.
   na (mag weg): functie die hoort of het gelukt is, vóór het opnieuw tekenen. */
function kbBewaar(lijst, id, velden, vraagTekst, na) {
  if (!kbKanOpslaan() || KB.bewaar) return;
  var sleutel = lijst + "|" + id;
  KB.bewaar = sleutel; KB.opslagFout = ""; kbTeken();
  var rij = {
    klant: INSTELLINGEN.klant, lijst: lijst, vraag_id: id,
    oordeel: velden.oordeel || null,
    antwoord: velden.antwoord ? String(velden.antwoord).slice(0, 4000) : null,
    waarde: velden.waarde || null,
    vraag_tekst: vraagTekst ? String(vraagTekst).slice(0, 4000) : null
  };
  KB.sb.from("kb_antwoorden").upsert(rij, { onConflict: "klant,lijst,vraag_id" })
    .select("lijst,vraag_id,oordeel,antwoord,waarde,bijgewerkt_op").then(function (r) {
      KB.bewaar = "";
      if (r.error || !(r.data || []).length) { KB.opslagFout = sleutel; console.warn(r.error); }
      else { KB.ant[sleutel] = r.data[0]; delete KB.concept[sleutel]; }
      if (na) na(!KB.opslagFout);
      kbConceptBewaar();
      kbTeken();
    });
}
function kbVink(id, aan) {
  if (!kbKanOpslaan() || !KB.stappenTabel || KB.bewaar) return;
  var sleutel = "stap|" + id;
  KB.bewaar = sleutel; KB.opslagFout = ""; kbTeken();
  KB.sb.from("kb_stappen").upsert({ klant: INSTELLINGEN.klant, stap_id: id, gedaan: !!aan }, { onConflict: "klant,stap_id" })
    .select("stap_id,gedaan,door_naam,op").then(function (r) {
      KB.bewaar = "";
      if (r.error || !(r.data || []).length) { KB.opslagFout = sleutel; console.warn(r.error); }
      else { KB.stappen[id] = r.data[0]; }
      kbTeken();
    });
}

/* ---------- status van een antwoord ---------- */
/* null (geen antwoord), of {s: 'nieuw' | 'gezien' | 'verwerkt' | 'vraag terug', n: notitie, op} */
function kbStatus(lijst, id) {
  var a = kbAntwoord(lijst, id); if (!a) return null;
  var v = KB.verw[lijst + "|" + id];
  if (!v || (a.bijgewerkt_op && new Date(a.bijgewerkt_op) > new Date(v.versie))) return { s: KB.verwFout ? "onbekend" : "nieuw" };
  return { s: v.status, n: v.notitie, op: v.verwerkt_op };
}
function kbStatusLabel(st) {
  if (!st) return "";
  var d = st.op ? kbDatum(st.op) : "", n = st.n ? '<span class="st-notitie">' + kbH(st.n) + "</span>" : "";
  if (st.s === "onbekend") return '<span class="st st-nieuw">Opgeslagen</span>';
  if (st.s === "nieuw") return '<span class="st st-nieuw">Opgeslagen · nog niet door ons gelezen</span>';
  if (st.s === "gezien") return '<span class="st st-gezien">Gelezen op ' + d + " · we gaan ermee aan de slag</span>" + n;
  if (st.s === "vraag terug") return '<span class="st st-terug">We hebben een vervolgvraag · ' + d + "</span>" + n;
  return '<span class="st st-verwerkt">Verwerkt ' + d + "</span>" + n;
}
function kbOpslagFout(sleutel) {
  return KB.opslagFout === sleutel ? '<p class="fout">Opslaan is niet gelukt. Probeer het opnieuw.</p>' : "";
}

/* ---------- klikken en typen: één luisteraar, geen code in de HTML ---------- */
var KB_ACTIES = {
  login: function () { kbLogin(); },
  vergeten: function () { kbVergeten(); },
  "nieuw-ww": function () { kbNieuwWw(); },
  uit: function () { kbUit(); },
  tab: function (el) { KB.tab[el.getAttribute("data-blad")] = el.getAttribute("data-tab"); kbTeken(); },
  filter: function (el) { KB.filter[el.getAttribute("data-blad")] = el.getAttribute("data-filter"); kbTeken(); }
};
function kbKlik(e) {
  var el = e.target.closest ? e.target.closest("[data-actie]") : null;
  if (!el || el.disabled) return;
  var f = KB_ACTIES[el.getAttribute("data-actie")];
  if (f) { e.preventDefault(); f(el); }
}
/* Wie een tekstveld verlaat, hoeft niet apart op Opslaan te klikken. */
function kbVerlaat(e) {
  var k = e.target && e.target.getAttribute ? e.target.getAttribute("data-concept") : null, veld = e.target;
  if (!k || k.indexOf("vragen|") !== 0) return;
  /* Even wachten: klikt de klant op een keuze of op Opslaan, dan slaat die klik de tekst al op. */
  setTimeout(function () {
    if (KB.concept[k] == null || KB.bewaar) return;
    KB_ACTIES["vr-bewaar"](veld);
  }, 400);
}
function kbInvoer(e) {
  var k = e.target && e.target.getAttribute ? e.target.getAttribute("data-concept") : null;
  if (k) {
    KB.concept[k] = e.target.value;
    if (k === KB_BEWAARD) kbConceptBewaar();
    /* Wie verder typt, heeft de melding bij dat veld gelezen. */
    if (KB.melding[k]) { delete KB.melding[k]; var m = document.querySelector('[data-melding="' + k.replace(/"/g, "") + '"]'); if (m) m.remove(); }
  }
}

/* ---------- tekenen ---------- */
function kbLoginBlok() {
  return '<div class="kaart login"><h2>Inloggen</h2>'
    + "<p>" + kbU("Log in om je antwoorden te bekijken en op te slaan.", "Log in om uw antwoorden te bekijken en op te slaan.") + "</p>"
    + (KB.fout ? '<p class="fout">' + kbH(KB.fout) + "</p>" : "")
    + (KB.bericht ? '<p class="melding">' + kbH(KB.bericht) + "</p>" : "")
    + (KB.sb ? '<label>E-mailadres<input id="kb-mail" type="email" autocomplete="username" value="' + kbH(KB.concept.mail || "") + '"></label>'
      + '<label>Wachtwoord<input id="kb-ww" type="password" autocomplete="current-password"></label>'
      + '<button class="knop" data-actie="login"' + (KB.bezig ? " disabled" : "") + ">" + (KB.bezig ? "Bezig…" : "Inloggen") + "</button>"
      + ' <button class="knop licht" data-actie="vergeten"' + (KB.bezig ? " disabled" : "") + ">Wachtwoord vergeten</button>" : "")
    + "</div>";
}
function kbWwBlok() {
  return '<div class="kaart login"><h2>Kies een wachtwoord</h2>'
    + "<p>" + kbU("Kies een wachtwoord van minstens 12 tekens. Daarmee log je voortaan in.", "Kies een wachtwoord van minstens 12 tekens. Daarmee logt u voortaan in.") + "</p>"
    + (KB.fout ? '<p class="fout">' + kbH(KB.fout) + "</p>" : "")
    + '<label>Nieuw wachtwoord<input id="kb-ww1" type="password" autocomplete="new-password"></label>'
    + '<label>Nog een keer<input id="kb-ww2" type="password" autocomplete="new-password"></label>'
    + '<button class="knop" data-actie="nieuw-ww"' + (KB.bezig ? " disabled" : "") + ">" + (KB.bezig ? "Bezig…" : "Opslaan") + "</button></div>";
}
function kbNav(nu) {
  return '<nav class="nav">' + KB_BLADEN.filter(function (b) { return kbBladAan(b[0]); }).map(function (b) {
    return '<a href="#/' + b[0] + '"' + (b[0] === nu ? ' class="nu" aria-current="page"' : "") + ">" + kbH(kbBladNaam(b[0])) + "</a>";
  }).join("") + kbNavDemo() + "</nav>";
}
/* Extra menuknop naar een demo buiten het beheer (instellingen.js: demo). Alleen https, opent in een nieuw tabblad. */
function kbNavDemo() {
  var d = INSTELLINGEN.demo;
  if (!d || !/^https:\/\//.test(d.adres || "")) return "";
  return '<a class="nav-demo" href="' + kbH(d.adres) + '" target="_blank" rel="noopener noreferrer" title="Opent in een nieuw tabblad">'
    + kbH(d.titel || "Demo") + ' <span aria-hidden="true">↗</span></a>';
}
function kbTeken() {
  var el = document.getElementById("beheer"); if (!el) return;
  var kop = '<header class="kop"><div><span class="kop-klant">' + kbH(INSTELLINGEN.naam) + "</span><h1>" + kbH(INSTELLINGEN.titel) + "</h1></div>"
    + (KB.gebruiker && KB.geladen ? '<p class="wie">Ingelogd als <b>' + kbH(KB.naam) + '</b> · <a href="#" data-actie="uit">uitloggen</a></p>' : "")
    + "</header>";
  if (!kbVoorbeeld() && KB.kiesWw && KB.gebruiker) { el.innerHTML = kop + kbWwBlok(); return; }
  if (!kbVoorbeeld() && !(KB.gebruiker && KB.geladen)) {
    el.innerHTML = kop + (KB.gebruiker && KB.bezig ? '<p class="leeg">Laden…</p>'
      : KB.gebruiker ? '<div class="kaart login"><p class="fout">' + kbH(KB.fout || "Laden is niet gelukt.") + '</p><button class="knop licht" data-actie="uit">Uitloggen</button></div>'
      : kbLoginBlok());
    return;
  }
  var r = kbRoute(), blad = { overzicht: ovBlad, kaart: ktBlad, vragen: vrBlad, beoordelen: boBlad, stappenplan: spBlad, inbeeld: ibBlad, afstemming: afBlad, wijzigingen: wjBlad }[r];
  /* Wie typt, raakt bij opnieuw tekenen de plek in het veld niet kwijt. */
  var actief = document.activeElement && document.activeElement.getAttribute ? document.activeElement.getAttribute("data-concept") : null;
  el.innerHTML = kop
    + (kbVoorbeeld() ? '<p class="melding">Voorbeeld: de opslag is nog niet ingesteld. ' + kbU("Je kunt alles lezen", "U kunt alles lezen") + ", maar er wordt niets bewaard.</p>" : "")
    + kbNav(r) + '<main class="blad">' + blad() + "</main>"
    + '<footer class="voet">' + kbVoet() + "</footer>";
  if (actief) {
    var veld = el.querySelector('[data-concept="' + actief.replace(/"/g, "") + '"]');
    if (veld) { veld.focus(); try { veld.setSelectionRange(veld.value.length, veld.value.length); } catch (e) {} }
  }
}

/* Voetregel. Met een credit in instellingen.js wordt het een link naar de bouwer; de klantsleutel gaat
   mee als herkomst. Zonder credit: alleen de naam van de bouwer. */
function kbVoet() {
  var c = INSTELLINGEN.credit;
  if (!c || !c.tekst || String(c.adres || "").indexOf("https://") !== 0) return "Gebouwd en bijgehouden door " + kbH(INSTELLINGEN.bouwer);
  var adres = c.adres + (c.adres.indexOf("?") < 0 ? "?" : "&") + "van=" + encodeURIComponent(INSTELLINGEN.klant + "-beheer");
  return '<a href="' + kbH(adres) + '" target="_blank" rel="noopener noreferrer">' + kbH(c.tekst) + "</a>";
}

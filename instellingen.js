/* Instellingen van dit beheer. Eén bestand per klant; dit is de enige plek waar het adres
   en de sleutel van de opslag staan.
   LET OP: alleen de publieke sleutel ("publishable" of "anon") mag hier staan. Die geeft zonder
   inlog geen toegang tot iets. Een geheime sleutel hoort nooit in deze repo. */
var INSTELLINGEN = {
  /* Klantsleutel: kleine letters, cijfers en streepjes. Staat in elke rij van de opslag.
     Na de eerste opslag nooit meer wijzigen. */
  klant: "naaldenraad",
  naam: "Naald&Raad",              /* zoals de klant het zelf schrijft */
  bouwer: "TankeSmed",             /* wie het beheer bouwt en bijhoudt */
  /* Credit in de voetregel: een link naar de bouwer. Weglaten = alleen de naam van de bouwer. */
  credit: { tekst: "Gesmeden door Jons Tankesmed", adres: "https://tankesmed.com/gesmeden" },
  titel: "Samenwerking website",   /* kop boven het beheer */
  aanspreekvorm: "je",             /* "je" of "u"; geldt voor alle vaste teksten */
  kleur: "#A31866",                /* steunkleur van knoppen en koppen */

  /* Bladen aan of uit. Het Overzicht staat altijd aan. */
  bladen: {
    vragen: true,
    beoordelen: true,
    afstemming: true,
    wijzigingen: true,
    stappenplan: true,
    inbeeld: true,                 /* de route van het stappenplan als tekening */
    kaart: true                    /* zo werkt je site: de praatplaat, met de stand uit het stappenplan */
  },
  /* Vrij berichtveld op het Overzicht: de klant kan iets melden of vragen buiten de vragenlijst om.
     true = aan; weglaten of false = uit. Zet het pas aan als de bestanden 0002, 0003 en 0004 in supabase/
     zijn uitgevoerd: zonder 0002 mislukt elk bericht. */
  berichten: true,

  /* Menuknop naar de demo van het boeken, buiten dit beheer. Leeg adres = geen knop. Alleen een https-adres.
     De demo mag geen echte gegevens tonen: dit adres en de knop zijn voor iedereen zichtbaar. */
  demo: { titel: "Probeer het boeken", adres: "https://samenwerking.naaldenraad.nl/proef/" },

  /* Wie een stap doet. De sleutels (klant, wij, samen) staan vast; de namen kies je per klant. */
  rollen: { klant: "Jij", wij: "TankeSmed", samen: "Samen" },

  /* Vaktermen met uitleg. Elke term in een vraag, stap of logboekregel krijgt een stippellijn;
     aanwijzen of tikken toont de uitleg. Schrijf op wat het voor de klant betekent. */
  termen: [
    ["betaaldienst", "Het bedrijf dat de betalingen op je site afhandelt. Het geld komt daarna op je eigen rekening."],
    ["verwerkersovereenkomst", "Een overeenkomst tussen jou en ons. Daarin staat hoe wij omgaan met de gegevens van jouw klanten. De wet vraagt hierom."],
    ["privacyverklaring", "De pagina op je site waar staat wat je met de gegevens van bezoekers doet."],
    ["proefboeking", "Een boeking om te testen, voordat het boeken opengaat voor bezoekers."],
    ["database", "De plek waar de gegevens van je site staan, zoals aanmeldingen en straks boekingen en strippenkaarten."],
    ["reservekopie", "Een kopie van de gegevens in de database. Die wordt elke dag gemaakt en een beperkt aantal dagen bewaard."],
    ["inloggen in twee stappen", "Na je wachtwoord bevestig je met je telefoon dat jij het bent, bijvoorbeeld met een code uit een app."],
    ["mailbox", "Een eigen postvak waarin je mail binnenkomt en van waaruit je mail verstuurt."],
    ["persoonlijke link", "Een link in een mail die alleen voor één cursist is. Wie de link opent, komt bij de lessen van die cursist."],
    ["domein", "Het adres van je site, naaldenraad.nl. Je huurt het per jaar en het staat op jouw naam."],
    ["voorwaarden", "De spelregels voor wie online koopt, zoals afzeggen, geldigheid en terugkrijgen. Ze staan op je site."],
    ["mijlpaal", "Een moment waarop een deel van je site klaar is en open kan."]
  ],

  /* De opslag (Supabase). Leeg laten = voorbeeldmodus: alles is leesbaar, opslaan staat uit. */
  opslag: {
    url: "https://lwgntntfuxcvddnnwcrf.supabase.co",
    sleutel: "sb_publishable_rjhcKoysduD-04YGrfrXqQ_IH9q00zT"
  },

  /* Wat nooit in deze repo mag staan. `omschrijving` is voor mensen en voor de werkafspraken;
     `patronen` (reguliere expressies) gebruikt tools/controleer.js om elke wijziging na te lopen.
     Vul aan met wat de branche van de klant vraagt. */
  nooitInRepo: {
    omschrijving: [
      "handelscijfers: omzet, marge, inkoop, voorraadwaarde",
      "persoonsgegevens: e-mailadressen, telefoonnummers, adressen van personen",
      "sleutels en wachtwoorden"
    ],
    patronen: [
      "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[a-z]{2,}",
      "(omzet|marge|inkoopprijs|voorraadwaarde)\\s*[:=]?\\s*(€|EUR)?\\s*\\d"
    ]
  }
};

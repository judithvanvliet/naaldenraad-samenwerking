/* Stappenplan: wat we gaan doen, waarom, en wie wat doet.
   titel      naam van het blad.
   versie     datum van de laatste wijziging (JJJJ-MM-DD).
   kort       twee of drie zinnen: waar gaan we heen.
   groepen    de route, in volgorde. Begin met wat de klant zelf moet regelen.
     items    de stappen:
       id         vast en uniek. NOOIT wijzigen: het vinkje van de klant hangt eraan.
                  Een nieuwe stap krijgt een nieuw id; bestaande id's blijven.
       wie        "klant", "wij" of "samen".
       titel, wat, waarom
       hoe        (mag weg) korte stappen voor de klant.
       doorlopend true = loopt door, niet af te vinken.
   verandert  rijen [onderwerp, nu, straks, waarom].
   blijft     wat niet verandert. Dat neemt zorg weg.
   partijen   rijen [wie, wat die doet, toelichting]. Neem ook de andere partijen van de klant op.
   later      (mag weg) slotzin over wat na dit stappenplan komt.
   beeld      begin- en eindpunt van de tekening op het blad In beeld. Een groep met beeld: false
              staat niet als fase op de route.
   wanneer    (per groep, mag weg) moment van een mijlpaal. Groepen met `wanneer` staan als mijlpaal
              op het blad Zo werkt je site. */
var STAPPENPLAN = {
  titel: "Naar boeken en betalen",
  versie: "2026-12-14",
  kort: "Je site staat live. Vanaf 10 december kunnen ouders de gratis proefworkshop voor kinderen boeken. Daarna volgt betaald boeken, en die datum kiezen we samen. Dat is een indicatie, geen toezegging.",
  beeld: { start: "Je site staat live", doel: "Bezoekers boeken en betalen op je site" },
  groepen: [
    {
      titel: "Eerst regelen",
      uitleg: "Hier begint het mee.",
      items: [
        {
          id: "s-overeenkomst", wie: "samen", titel: "De verwerkersovereenkomst tekenen",
          wat: "Wij sturen een voorstel. Jij leest het en we tekenen allebei. Als bijlage komt erbij wat je intrekt als we ooit stoppen.",
          waarom: "Wij werken met gegevens van jouw klanten. De wet vraagt dat we dat samen vastleggen. Zonder handtekening komen er geen echte klantgegevens in het boeken."
        },
        {
          id: "k-vragen", wie: "klant", titel: "De eerste vragen beantwoorden",
          wat: "Op het blad Vragen staan vragen over je rooster, je prijzen en de Kids Studio.",
          waarom: "Met jouw antwoorden zetten wij de lessen en strippenkaarten klaar."
        },
        {
          id: "k-leslocatie", wie: "klant", titel: "Je leslocatie en lestijden vastleggen",
          wat: "Je spreekt af waar en op welke dagen en tijden je lesgeeft.",
          waarom: "Zonder vaste dagen kan niemand een les boeken."
        },
        {
          id: "k-lesteksten", wie: "klant", titel: "De teksten van je lessen uitwerken",
          wat: "Je werkt per les de tekst uit. Dat doe je op de plek waar je nu ook je lessen en foto's aanpast.",
          waarom: "Bezoekers kiezen een les op basis van die tekst."
        },
        { id: "w-kosten", wie: "wij", titel: "Een betaaldienst voorstellen, met de kosten", wat: "Wij stellen een betaaldienst voor. We zetten de kosten voor je op een rij. Jij beslist.", waarom: "Je weet vooraf wat betalen op de site je kost." },
        {
          id: "k-kvk", wie: "klant", titel: "Je handelsnaam nakijken in het KvK-register",
          wat: "Je kijkt na of Naald&Raad als handelsnaam bij jouw bedrijf staat.",
          waarom: "Mollie kijkt of de naam op je site past bij het register."
        },
        {
          id: "k-betaalaccount", wie: "klant", titel: "Een account bij Mollie aanvragen",
          wat: "Het account komt op jouw naam. Wij helpen je erdoorheen. Mollie controleert je gegevens in één tot tien werkdagen.",
          waarom: "Staat het op jouw naam, dan is het van jou. Er hoeft later niets te worden overgedragen."
        },
        {
          id: "k-mailbox", wie: "klant", titel: "Een eigen mailbox bestellen bij Mijndomein",
          wat: "Je vraagt eerst na of de korting voor jou geldt. Daarna bestel je alleen de mailbox.",
          waarom: "Cursisten krijgen straks mail van je info-adres. Met een eigen mailbox lees en beantwoord je die als Naald&Raad."
        },
        {
          id: "w-mailinstellingen", wie: "wij", titel: "Je mail goed laten aankomen",
          wat: "Na je bestelling zetten wij de instellingen van je domein goed. De oude doorstuurdienst halen we uit de privacyverklaring.",
          waarom: "Zo komt je mail in je nieuwe mailbox binnen en raakt er niets kwijt."
        },
        {
          id: "k-tweede-mailadres", wie: "klant", titel: "Je tweede mailadres aanmaken",
          wat: "Je koos info@ voor cursisten en judith@ voor jezelf. Het adres dat je nog niet hebt, maak je aan in je mailbox bij Mijndomein. Lukt dat niet, dan doen we het samen.",
          waarom: "Dan gaat de mail van cursisten naar info@ en komen herstelmails van je eigen accounts daar niet tussen."
        },
        {
          id: "k-gmail-omzetten", wie: "klant", titel: "In het nieuwe jaar je mail omzetten",
          wat: "Tot de jaarwisseling blijft het doorsturen naar Gmail aan. Daarna voeg je je mailbox als extra account toe aan Gmail of Outlook op je telefoon, en pas dan gaat het doorsturen uit.",
          waarom: "Zo staat je mail van Naald&Raad op één plek en mis je in de tussentijd niets."
        },
        {
          id: "s-toegang", wie: "samen", titel: "Eigen inlog voor TankeSmed, gedeelde inlog weg",
          wat: "Jij geeft ons een eigen inlog in je database en een eigen sleutel bij je website. Daarna vervalt de inlog die we nu delen.",
          waarom: "Zo zie jij wie er bij je gegevens kan, en kun je onze toegang altijd zelf intrekken."
        },
        {
          id: "k-mailwachtwoord", wie: "klant", titel: "Een nieuw wachtwoord kiezen voor de mailbox van info@",
          wat: "Je kiest bij Mijndomein een nieuw wachtwoord voor de mailbox van info@. Neem een wachtwoord dat je nergens anders gebruikt en bewaar het bij je andere wachtwoorden. Stuur het niet naar ons. Lees je deze mailbox ook op je telefoon, dan vul je daar het nieuwe wachtwoord in.",
          waarom: "De site logt met dit wachtwoord in om je mail te lezen en te versturen. Wil je dat later stoppen, dan wijzig je het wachtwoord en kan de site er niet meer bij."
        },
        {
          id: "k-mollie-sleutels", wie: "klant", titel: "De sleutels van Mollie opzoeken",
          wat: "In je account bij Mollie staan twee sleutels, een om te testen en een voor echte betalingen. Je zoekt de pagina op waar ze staan, zodat je hem bij onze afspraak snel opent. Kopieer de sleutels niet naar een mail of een bericht.",
          waarom: "Met de testsleutel proberen we het betalen zonder echt geld. De sleutel voor echte betalingen komt er pas in als de verwerkersovereenkomst getekend is en jij zegt dat het open mag."
        },
        {
          id: "s-koppelen", wie: "samen", titel: "Je mailbox en Mollie koppelen aan je site",
          wat: "In een afspraak van ongeveer een half uur zet je de testsleutel van Mollie in het afgesloten deel bij je database. Jij logt in en wij wijzen de weg. Tijdens het plakken deel je je scherm even niet. Het wachtwoord van je mailbox volgt als de verwerkersovereenkomst getekend is, want daarna staat er mail van je cursisten in je database. We koppelen de mailbox alleen als info@ een eigen mailbox is.",
          waarom: "Zo gaan je wachtwoord en je sleutel niet per mail of bericht rond, en weet jij waar ze staan. Wij vragen je er nooit om, ook niet aan de telefoon."
        },
        {
          id: "s-koppeling-proef", wie: "samen", titel: "Een testbetaling en een testmail",
          wat: "Direct na het koppelen doen we één betaling met de testsleutel. Is de mailbox gekoppeld, dan sturen we een mail vanaf info@ en kijken we of een antwoord in het beheer van je site aankomt.",
          waarom: "Dan weten we dat de koppeling werkt. Voor echte betalingen doen we later samen nog een proefboeking."
        }
      ]
    },
    {
      titel: "Wat al werkt", beeld: false, wanneer: "live sinds 14 november",
      uitleg: "Dit staat er al. Je hoeft hier niets voor te doen.",
      items: [
        { id: "w-site", wie: "wij", titel: "De site staat live", wat: "Bezoekers lezen over je lessen en over jou. Ze kunnen zich aanmelden voor nieuws. Lessen en foto's pas je zelf aan.", waarom: "Zo bouw je al een lijst op van mensen met interesse." }
      ]
    },
    {
      titel: "Mijlpaal A · proefworkshop voor kinderen", wanneer: "10 december",
      uitleg: "Vanaf 10 december kunnen ouders de gratis proefworkshop van 23 december boeken. Dat is meteen de eerste proef van het boeken. Betalen is hier nog niet nodig.",
      items: [
        { id: "w-accounts", wie: "wij", titel: "Een account met wachtwoord voor cursisten", wat: "Cursisten maken een account aan, loggen in en kunnen een nieuw wachtwoord aanvragen als ze het vergeten zijn.", waarom: "Zo ziet iedereen alleen de eigen boekingen." },
        { id: "w-ouderaccount", wie: "wij", titel: "Eén account voor een ouder met meer kinderen", wat: "Een ouder boekt met één e-mailadres. Bij elke boeking vult de ouder de voornaam van het kind in.", waarom: "Ouders hoeven niet per kind een account te maken." },
        { id: "w-lesblokken-beheer", wie: "wij", titel: "Zelf lessen openzetten en sluiten", wat: "In je beheer zet je zelf een les open of dicht. Lessen voor volwassenen duren twee uur, voor kinderen anderhalf uur. Een les begint op een heel uur, een half uur of een kwartier, zoals je op het blad Vragen koos.", waarom: "Jij bepaalt wanneer je beschikbaar bent." },
        { id: "w-boekpagina-kids", wie: "wij", titel: "De boekpagina voor de proefworkshop", wat: "Twee gratis workshops van een uur, van 10.00 tot 11.00 en van 11.15 tot 12.15, elk met zes plekken. De naam van je leslocatie staat erbij. Een wachtlijst voor extra aanmeldingen komt na 10 december. Via het menu en de homepagina kom je er snel.", waarom: "Ouders boeken zelf en staan daarna bij jou geregistreerd." },
        { id: "w-plek", wie: "wij", titel: "Een plek een kwartier vasthouden", wat: "Wie boekt, houdt de plek een kwartier vast. Is er dan niet bevestigd, dan komt de plek weer vrij.", waarom: "Zo blijft een les niet vol staan met halve boekingen." },
        { id: "w-deelnemers", wie: "wij", titel: "De deelnemerslijst in je beheer", wat: "Je ziet voornaam, telefoonnummer en e-mailadres. Een afdruk toont alleen voor- en achternaam. Een deelnemer ziet alleen de eigen aanmelding.", waarom: "Je kunt iedereen bereiken als een les niet doorgaat." },
        { id: "w-privacy", wie: "wij", titel: "De privacyverklaring bijwerken", wat: "Wij schrijven erbij hoe we omgaan met accounts en adresgegevens, ook van ouders die voor hun kind boeken. Ook dat de gegevens in je database staan en dat we ze verwijderen na een periode zonder activiteit. Je krijgt de tekst hier ter beoordeling.", waarom: "Bij boeken vraag je meer gegevens dan nu." },
        { id: "w-reservekopie", wie: "wij", titel: "Elke nacht een reservekopie", wat: "Zodra er echte accounts zijn, maken wij elke nacht een kopie van je database.", waarom: "Bij een storing kunnen we terug naar de stand van de nacht ervoor." },
        { id: "k-vakantieactiviteit", wie: "klant", titel: "De workshop aanmelden als vakantieactiviteit", wat: "Op 11 december zet je de workshop online bij het lokale platform voor vakantieactiviteiten, met kerstvakantieactiviteit in de kop.", waarom: "Ouders klikken door naar je site en melden zich daar aan. Zo kun je ze later mailen." },
        { id: "k-lesblok-kids", wie: "klant", titel: "Een lesblok voor de Kids Studio op je site zetten", wat: "Je voegt in het beheer van je site een lesblok toe met Kids of Kinder in de titel, bijvoorbeeld Kids Studio. Dat doe je op de plek waar je ook je andere lesblokken aanpast. Daarna kiest een ouder in het aanmeldformulier Voor mijn kind.", waarom: "Op je site staat een blok over de gratis proefles, met een knop naar het aanmeldformulier. Met een lesblok voor kinderen geeft een ouder daar aan dat het om een kind gaat, en zie jij in je beheer welke aanmeldingen voor de Kids Studio zijn. De ouder vult alleen de eigen voornaam en het e-mailadres in. De naam van het kind vragen we pas bij het boeken." }
      ]
    },
    {
      titel: "Mijlpaal B · betaald boeken", wanneer: "datum kiezen we samen",
      uitleg: "Daarna kunnen mensen lessen, cursussen en strippenkaarten op je site kopen en betalen.",
      items: [
        { id: "w-boeken", wie: "wij", titel: "Lessen boeken op de site", wat: "Een agenda met je lessen. Mensen kiezen een les en reserveren een plek. Is een les vol, dan sluit het boeken voor die les.", waarom: "Je hoeft geen lijsten bij te houden." },
        { id: "w-strippenkaart", wie: "wij", titel: "Strippenkaarten kopen en gebruiken", wat: "Strippenkaarten van drie, vijf, acht en twaalf lessen. De strippen komen als tegoed op het account en mensen boeken zelf per les. Wie op tijd afzegt, krijgt de strip terug.", waarom: "De site telt de strippen. Dat hoef jij niet te doen." },
        { id: "w-cursus", wie: "wij", titel: "Een cursus in één keer kopen", wat: "Wie een cursus koopt, staat meteen ingeboekt op alle data en ziet die in het account. Een gemiste les staat daar als nog in te halen.", waarom: "Je plant een inhaalmoment in je beheer en iedereen ziet waar die staat." },
        { id: "w-verplaatsen", wie: "wij", titel: "Een les verplaatsen", wat: "Zijn er twee aanmeldingen of minder, dan verplaats je een les naar een andere datum. De deelnemers gaan mee.", waarom: "Zo hoef je een kleine les niet af te zeggen." },
        { id: "w-korting", wie: "wij", titel: "Kortingen bij de opening", wat: "Korting in procenten op een strippenkaart, en korting op een losse les als je een vriendin meeneemt.", waarom: "Daarmee trek je bij de opening nieuwe cursisten." },
        { id: "w-betalen", wie: "wij", titel: "Betalen op de site", wat: "Wij koppelen Mollie aan de site. Is Mollie nog niet klaar, dan werken we tijdelijk met een betaalverzoek.", waarom: "Mensen betalen bij het boeken." },
        { id: "s-voorwaarden", wie: "samen", titel: "Voorwaarden voor online verkoop", wat: "Wij maken samen met jou een voorstel. Daarna kijkt iemand het na. Zie de vraag daarover op het blad Vragen.", waarom: "Wie online koopt, moet vooraf weten wat de spelregels zijn." },
        { id: "w-voettekst", wie: "wij", titel: "Een uitgebreide voettekst", wat: "Onderaan je site komen je btw-nummer en de links naar de voorwaarden en de privacyverklaring.", waarom: "Dat hoort op een site waar mensen kopen." },
        { id: "w-ontwerp-live", wie: "wij", titel: "Het nieuwe ontwerp van de lesblokken live", wat: "Zodra het boeken werkt. Duurt dat lang, dan zetten we de lessen eerder online.", waarom: "Mensen zien dan meteen wat er is." },
        { id: "k-fotos", wie: "klant", titel: "Nieuwe foto's op je leslocatie", wat: "Foto's met de naaimachines en een paar mensen aan het werk.", waarom: "Een rustige, echte foto maakt je site sterker." }
      ]
    },
    {
      titel: "Testen en openzetten",
      items: [
        { id: "s-testen", wie: "samen", titel: "Samen een proefboeking doen", wat: "We boeken, betalen en annuleren een les op proef. Jij kijkt of het klopt met hoe jij het wilt.", waarom: "Jij kent je lessen en je klanten het best." },
        { id: "k-akkoord", wie: "klant", titel: "Jij zegt of het open mag", wat: "Pas na jouw akkoord kunnen bezoekers betaald boeken.", waarom: "Er gaat niets open zonder dat jij het hebt gezien." }
      ]
    }
  ],
  verandert: [
    ["Wat bezoekers kunnen", "Mensen melden zich aan voor nieuws.", "Mensen kunnen daarnaast met een eigen account een les, cursus of strippenkaart boeken en betalen.", "Jij kunt je richten op lesgeven."]
  ],
  blijft: [
    "Wij halen je site niet offline om te bouwen.",
    "Lessen en foto's pas je zelf aan, net als nu.",
    "Wie zich al aanmeldde voor nieuws, blijft op je lijst.",
    "Je domein blijft bij Mijndomein. Er verhuist niets.",
    "Er gaat niets open zonder jouw akkoord."
  ],
  partijen: [
    ["TankeSmed", "Bouwt je site.", "Krijgt een eigen inlog die jij kunt intrekken."],
    ["Je leslocatie", "Daar geef je je lessen.", "De naam mag op de boekpagina."],
    ["Mollie", "Handelt de betalingen af.", "Het account komt op jouw naam. Het geld gaat naar je eigen rekening."],
    ["Mijndomein", "Je domein en straks je mailbox.", "Blijft zoals het is."]
  ],
  later: "Later kan er meer bij. Denk aan inloggen in twee stappen voor jouw beheer, je lessen in de agenda op je telefoon, een bericht als er een plek vrijkomt, een tweede beheerder en een nieuwsbrief. Wie een half jaar niet actief was, krijgt dan ook de vraag of die aangemeld wil blijven."
};

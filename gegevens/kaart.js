/* Kaart: zo werkt je site. De praatplaat van 11 november als blad, bijgewerkt na het overleg van 1 december.
   Wat bij een stap hoort, volgt de vinkjes in het stappenplan: `stappen` noemt de id's uit
   gegevens/stappenplan.js. De mijlpalen komen uit de groepen daar met een `wanneer`.
   versie   datum van de laatste wijziging (JJJJ-MM-DD).
   keten    de route van bezoeker tot klantenbestand. icoon: persoon, scherm, slot, database, sleutel.
            accent: true = de kern. terug: true = de pijl ervoor wijst terug.
            kort (op de kaart), meer (bij aanklikken), stappen (id's), dienst (naam van de dienst).
   naast    twee blokken onder de keten, met dezelfde velden.
   accounts wat op naam van de klant staat. stap = id van de stap die het account regelt.
            vraag = id van een vraag waarvan het antwoord erbij hoort. bij = label naast de naam.
   lasten   pijlers, rijen [onderdeel, dienst, bedrag, toelichting], vergelijking [naam, van, tot],
            ideal = prijs per iDEAL-betaling in euro.
   Alleen prijzen van diensten (besluit John 1-12). Geen offerte- of lesprijzen, geen namen van
   personen, geen toekomstplannen voor een eigen pand. */
var KAART = {
  versie: "2026-12-02",
  intro: "Hoe de onderdelen van je site aan elkaar hangen, wat van jou is, en hoe we je vaste lasten laag houden. Klik op een onderdeel voor meer uitleg. De kaart loopt mee met de vinkjes in het stappenplan.",
  keten: [
    {
      id: "bezoeker", icoon: "persoon", naam: "Bezoeker",
      kort: "Vindt je via Google, Instagram, een flyer of je visitekaartje.",
      meer: "Wie wil boeken, maakt straks een account met een wachtwoord. Een ouder boekt met één account voor meer kinderen. Zonder account kom je eerst bij registreren of inloggen, en daarna boek je alsnog.",
      stappen: ["w-accounts", "w-ouderaccount"]
    },
    {
      id: "website", icoon: "scherm", naam: "Je website", dienst: "Netlify",
      kort: "naaldenraad.nl staat bij Netlify. Gratis, snel en beveiligd.",
      meer: "Vanaf de homepagina zie je alle soorten lessen. Per soort klik je door naar de uitleg met daaronder de data om te boeken. In het menu komt een knop om in te loggen. Netlify regelt ook het certificaat voor een beveiligde verbinding, zonder kosten.",
      stappen: ["w-site", "w-boekpagina-kids", "w-boeken"]
    },
    {
      id: "formulier", icoon: "slot", naam: "Formulier met slot", dienst: "Cloudflare",
      kort: "Aanmelden en boeken gaat via formulieren. Cloudflare houdt spam-robots buiten.",
      meer: "Wie een plek boekt, houdt die een kwartier vast. Is er dan niet bevestigd of betaald, dan komt de plek weer vrij. Zo blijft een les niet vol staan met halve boekingen.",
      stappen: ["w-plek"]
    },
    {
      id: "klantenbestand", icoon: "database", naam: "Jouw klantenbestand", dienst: "Supabase", accent: true,
      kort: "Eén eigen database bij Supabase, opgeslagen in Europa. Niemand anders kan erin kijken.",
      meer: "We beginnen met het gratis pakket, met elke nacht een reservekopie. Een betaald pakket komt pas als er veel gebruikers zijn. Hier staan accounts, boekingen en straks strippen en cursussen. Een deelnemer ziet alleen de eigen gegevens.",
      stappen: ["w-reservekopie", "w-strippenkaart", "w-cursus"]
    },
    {
      id: "beheer", icoon: "sleutel", naam: "Jij, in je beheer", terug: true,
      kort: "Je zet zelf lessen open of dicht en ziet wie er komt.",
      meer: "In je beheer zie je de deelnemers met voornaam, telefoonnummer en e-mailadres, zodat je iedereen kunt bereiken als een les niet doorgaat. Een afdruk toont alleen voor- en achternaam. Je kunt een les verplaatsen als er twee aanmeldingen of minder zijn.",
      stappen: ["w-lesblokken-beheer", "w-deelnemers", "w-verplaatsen"]
    }
  ],
  naast: [
    {
      id: "domein", icoon: "wereld", naam: "Domein en mail blijven bij Mijndomein", dienst: "Mijndomein",
      kort: "Je adres naaldenraad.nl wijst naar je website. Je info-adres krijgt een eigen mailbox.",
      meer: "Je bestelt alleen de mailbox. Een certificaat, een extra domein of een visitekaartje hoef je daar niet te bestellen. Na je bestelling zetten wij de instellingen van je domein goed, zodat de mail in je nieuwe mailbox binnenkomt.",
      stappen: ["k-mailbox", "w-mailinstellingen"]
    },
    {
      id: "code", icoon: "code", naam: "TankeSmed bouwt en bewaart de code",
      kort: "De code staat veilig in GitHub en gaat bij elke wijziging vanzelf naar je website.",
      meer: "Wij krijgen een eigen inlog in je database en een eigen sleutel bij je website. De inlog die we nu delen, vervalt. Zo kun jij onze toegang altijd zelf intrekken.",
      stappen: ["s-toegang"]
    }
  ],
  accounts: [
    { naam: "Mijndomein", wat: "domein en mailbox", stap: "k-mailbox" },
    { naam: "Netlify", wat: "je website online" },
    { naam: "Supabase", wat: "klantenbestand en inloggen", stap: "s-toegang" },
    { naam: "Cloudflare", wat: "bescherming tegen spam" },
    { naam: "Mollie", wat: "betalingen naar jouw rekening", stap: "k-betaalaccount", vraag: "v-betaaldienst-keuze" },
    { naam: "GitHub", bij: "bij TankeSmed", wat: "de code, over te dragen" }
  ],
  lasten: {
    pijlers: [
      ["Gratis basis", "Website, database en spamfilter draaien op gratis pakketten. Die zijn ruim genoeg voor een naaiatelier."],
      ["Betalen per gebruik", "Geen abonnement voor betalen. Mollie rekent alleen per betaling die binnenkomt."],
      ["Eén eigen systeem", "Site, boeken, strippenkaarten en klanten zitten in één geheel. Geen losse apps die elk een abonnement vragen."],
      ["Pas betalen bij groei", "Een betaald pakket is pas nodig bij veel bezoekers of veel gegevens. Dan is je zaak ook gegroeid."]
    ],
    rijen: [
      ["Domein en mailbox", "Mijndomein", "± € 1 + je mailbox", "De prijs van de mailbox vraag je nog na."],
      ["Website", "Netlify", "€ 0", ""],
      ["Klantenbestand en inloggen", "Supabase", "€ 0", "± € 23 bij groei"],
      ["Reservekopie elke nacht", "TankeSmed", "€ 0", ""],
      ["Spambescherming", "Cloudflare", "€ 0", ""],
      ["Online betalen", "Mollie", "€ 0", "+ € 0,32 per iDEAL-betaling"],
      ["Nieuwsbrief versturen", "mailtool, later", "€ 0", "gratis pakket"]
    ],
    vergelijking: [
      ["Jouw eigen systeem", 1, 1, true],
      ["Wix", 27, 37],
      ["Shopify met boekingsapp", 34, 44],
      ["JouwWeb met Momoyoga", 43, 78]
    ],
    schaal: 80,
    ideal: 0.32,
    /* Vergelijking van betaaldiensten, uitklapbaar onder de vaste lasten. Bron: kluisnotitie
       "2026-11-28 - Vergelijking betaaldiensten.md", tarieven gelezen op 28-11-2026.
       diensten: naam, vast (euro per maand), per (euro per iDEAL-betaling), inbegrepen (aantal betalingen
       in het maandbedrag), extra (tekst die achter het bedrag komt, als de dienst ook op het bedrag of de
       uitbetaling rekent; dan telt dat deel niet mee in de som), som: false = niet uit te rekenen
       (rechts = korte tekst in de kolom met bedragen),
       gekozen: true = de keuze, waarom (één zin). Geen lesprijzen en geen bank van de klant noemen. */
    betaaldiensten: {
      titel: "Hoe we de betaaldienst kozen",
      kort: "Acht betaaldiensten naast elkaar. De kosten per maand volgen de schuif hierboven.",
      intro: "We hebben de diensten vergeleken waarmee cursisten met iDEAL betalen en die bij een eenmanszaak passen. Gekeken is naar de kosten, de hulp in het Nederlands, de koppeling met je site en de overstap van iDEAL naar Wero.",
      diensten: [
        { naam: "Mollie", vast: 0, per: 0.32, gekozen: true, waarom: "Geen maandbedrag, hulp in het Nederlands, en voor Wero hoef je niets te doen." },
        { naam: "Stripe", vast: 0, per: 0.29, waarom: "Iets goedkoper per betaling, maar hulp in het Nederlands wordt niet toegezegd. Wero moeten wij er later zelf bij zetten." },
        { naam: "Pay.", vast: 0, per: 0.24, extra: "plus 0,25% van elk bedrag", waarom: "Rekent ook een deel van elk bedrag. Bij een strippenkaart valt dat duurder uit. Beperkte hulp in het gratis pakket." },
        { naam: "ING Checkout", vast: 0, per: 0.25, waarom: "Goedkoop, maar alleen met een zakelijke rekening bij ING." },
        { naam: "Buckaroo", vast: 0, per: 0.30, waarom: "De koppeling met je site vraagt meer bouwwerk. Hulp alleen op werkdagen." },
        { naam: "Tikkie Zakelijk", vast: 7.50, per: 0.25, inbegrepen: 20, waarom: "Vast bedrag per maand met twintig betalingen erin. Een melding van een betaling is niet gegarandeerd." },
        { naam: "Rabo OnlineKassa", vast: 10, per: 0.27, extra: "plus € 0,35 per uitbetaling", waarom: "Vast bedrag per maand, en alleen met een zakelijke rekening bij de Rabobank." },
        { naam: "SumUp", som: false, rechts: "2,5%", extra: "2,5% van elk bedrag", waarom: "Bij online betalen gaat een deel van elk bedrag naar SumUp. Dat loopt bij een kaart flink op." }
      ],
      voet: "Bedragen zonder btw, gelezen op 28 november 2026 op de pagina's van de aanbieders. Aanbieders kunnen hun prijzen wijzigen. Terugbetalen is niet meegeteld."
    },
    voet: "Bedragen zijn een indicatie, zonder btw. Aanbieders kunnen hun prijzen wijzigen. Bij de apps zijn de kosten van het inrichten niet meegeteld."
  },
  doel: [
    "Precies jouw regels, met strippenkaarten van drie, vijf, acht en twaalf lessen, op tijd zelf afzeggen en een eigen plek voor de Kids Studio.",
    "Eén klantenbestand waarin je ziet wie er komt, wie een kaart heeft en wie de nieuwsbrief wil.",
    "Vaste lasten van een paar euro per maand. De kosten stijgen alleen mee als er meer betaald wordt.",
    "Later kunnen er functies bij, zonder dat je overstapt."
  ],
  weten: [
    "Er is geen helpdesk van een groot bedrijf. Bij een storing of wijziging bel je ons. Hoe we dat regelen, spreken we samen af.",
    "Alles is over te dragen. Je accounts staan op jouw naam en de code in GitHub geven we met uitleg mee.",
    "Gratis pakketten hebben grenzen. Wij houden in de gaten wanneer je daar in de buurt komt, zodat je niet verrast wordt."
  ]
};

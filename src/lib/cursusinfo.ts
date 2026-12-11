// Beschrijving van het aanbod, uit het document "Naald en Raad - cursussen" van Judith (mail 10-12-2026).
// Alleen taal- en tikfouten verbeterd; de inhoud is van Judith. Prijzen, data en plekken komen uit de database
// (lessoorten en cursussen), niet uit dit bestand.

export type Cursusinfo = {
  /** Anker op de pagina /cursussen. */
  id: string;
  titel: string;
  /** Korte opzet, bijvoorbeeld "6 lessen van 2 uur". */
  opzet: string;
  voorWie: string;
  inbegrepen: string;
  alineas: string[];
  /** Hoe je meedoet, als dat niet via de agenda gaat: een zin en een link naar buiten. */
  boeken?: { tekst: string; knop: string; url: string };
  /** Nog niet op de pagina, bijvoorbeeld omdat de cursus nog niet is ingepland. */
  verborgen?: boolean;
};

export const CURSUSINFO: Cursusinfo[] = [
  {
    id: "basiscursus",
    titel: "Basiscursus",
    opzet: "6 lessen van 2 uur, via de Volksuniversiteit Noordwijk",
    voorWie:
      "Iedereen die basiskennis wil opdoen of wiens naaikunsten flink zijn weggezakt. We nemen de naaimachine stap voor stap door en beginnen met een eenvoudig project.",
    inbegrepen: "Gebruik van de naaimachine, werkboek, oefenstoffen en koffie of thee.",
    alineas: [
      "Lijkt het je leuk om te leren werken met de naaimachine? In zes lessen leer je de basis van het naaien. Eerst leer je de machine kennen: hoe je hem inrijgt en instelt, hoe je de stof stikt en welke steken er allemaal zijn.",
      "Als dat een beetje gaat, maken we verspreid over de lessen twee dingen: een totebag en een etui. Ik leg stap voor stap uit wat de bedoeling is en je maakt het onder begeleiding zelf. Na de basiscursus heb je dus meteen twee zelfgemaakte items en de basiskennis om daarna verder te gaan.",
      "Alle benodigdheden zijn er, van tools tot fournituren en stoffen. Heb je een stofje liggen dat je graag wilt gebruiken? Neem het dan vooral mee. Er staan zes naaimachines klaar, en wil je leren naaien op je eigen machine van thuis, dan mag je die natuurlijk meenemen.",
    ],
    boeken: {
      tekst: "Voor deze cursus schrijf je je in via de Volksuniversiteit Noordwijk.",
      knop: "Inschrijven bij de Volksuniversiteit",
      url: "https://www.vu-noordwijk.nl/activiteiten/naald-raad",
    },
  },
  {
    id: "kleding-herstellen-en-maken",
    titel: "Kleding herstellen en (ver)maken",
    opzet: "6 lessen van 2 uur",
    voorWie:
      "Iedereen die de basis van de naaimachine al kent en de stap wil zetten naar het herstellen en maken van kleding. We oefenen eerst handige en creatieve reparatietechnieken en maken daarna samen een eigen mouwloos vest.",
    inbegrepen: "Gebruik van de naaimachine, werkboek (mag mee naar huis), oefenstoffen en koffie of thee.",
    alineas: [
      "Kun je al een beetje naaien en wil je leren hoe je je favoriete kleding een tweede leven geeft en zelf iets nieuws maakt? In deze cursus krijg je tips voor het repareren en veranderen van kleding, en maak je een nieuw kledingstuk.",
      "We beginnen met praktische technieken om kleding te herstellen en aan te passen. Je leert onder andere een kledingstuk inkorten of verlengen, een gat onzichtbaar dichtmaken en met de naaimachine een knoopsgat maken. Daarnaast gaan we creatief aan de slag met zichtbare reparaties: je maakt je eigen patches om gaten te dichten en werkt vlekken of gaatjes stijlvol weg met borduurwerk.",
      "Als je die technieken beheerst, maak je een mouwloos vest dat je het hele jaar kunt dragen. Je leert werken met een patroon en past het zo nodig aan op jouw maat. Daarna zet je het vest in elkaar, werk je het netjes af met biaisband, zet je er zakken op en maak je als je wilt een sluiting.",
      "Neem zelf een stof mee voor het vest; voor alle andere benodigdheden zorg ik. Er staan zes goede naaimachines klaar, maar werk je liever op je eigen machine, neem die dan gewoon mee naar de les.",
    ],
  },
  {
    id: "upcycle-cursus",
    titel: "Upcycle-cursus",
    opzet: "6 lessen van 2 uur, wordt nog ingepland",
    // Judith 11-12 (v-upcycle-plan): nog niet ingepland, voorlopig niet op de pagina.
    verborgen: true,
    voorWie:
      "Iedereen met basiskennis van de naaimachine die oude kleding of oud textiel op een creatieve en duurzame manier wil veranderen of omtoveren tot iets nieuws.",
    inbegrepen: "Gebruik van de naaimachine, werkboek, basisfournituren en koffie of thee.",
    alineas: [
      "Wereldwijd is er een enorm overschot aan kleding en textiel. Veel mooie stoffen en kledingstukken belanden onnodig op de afvalberg of blijven achter in de kast liggen, en dat is zonde, want met een beetje creativiteit geef je ze makkelijk een tweede leven.",
      "In deze cursus van zes weken werk je onder begeleiding aan je eigen upcycleproject. Je neemt zelf een of meer kledingstukken mee, oude stoffen zoals tafelkleden of gordijnen, of een combinatie daarvan. Samen kijken we wat er kan: hoe veranderen we het model zodat het weer helemaal bij je past, of hoe toveren we het om tot iets nieuws?",
      "Of je nu een te grote blouse vermaakt tot een hippe top, oude spijkerbroeken verwerkt tot een stoere tas of rok, of verschillende stoffen samenvoegt tot één ontwerp, ik begeleid je stap voor stap van idee tot eindresultaat. We werken met een werkboek vol tips en inspiratie dat je na afloop mee naar huis neemt.",
      "Neem dus je eigen kledingstukken of stoffen mee; voor de tools en basisfournituren zorg ik. Er staan zes goede naaimachines klaar, maar heb je thuis een eigen machine waarop je liever werkt, neem die dan gewoon mee.",
    ],
  },
  {
    id: "eigen-project",
    titel: "Werken aan je eigen project",
    opzet: "Les van 2 uur, per keer te boeken",
    voorWie:
      "De (licht) gevorderde naaister die zelfstandig met een naaimachine overweg kan en graag onder begeleiding aan een eigen project werkt.",
    inbegrepen: "Gebruik van de naaimachine, tools en basisfournituren, advies en koffie of thee.",
    alineas: [
      "Heb je al naai-ervaring, maar kom je thuis soms niet uit een ingewikkeld patroon of een lastige techniek? Of vind je het gewoon gezellig om samen met anderen aan een eigen project te werken? In deze les van twee uur werk je aan je eigen idee.",
      "Neem je eigen patroon, stof of die oude jeans die je wilt upcyclen mee. Ik help je met de moeilijke stapjes, zoals het doorgronden van de werkbeschrijving, het inzetten van een lastige rits of het aanpassen van de pasvorm, zodat je weer vooruitkomt en toewerkt naar een mooi eindresultaat.",
      "Je boekt deze les per keer. Je zit dus niet vast aan een reeks van een aantal weken en schrijft je in op de momenten dat het jou uitkomt en je hulp kunt gebruiken.",
      "Er staan zes goede naaimachines klaar, met alle basistools en basisfournituren zoals garen, spelden en patroonpapier. Werk je liever op je eigen machine? Neem die dan gerust mee.",
    ],
  },
  {
    id: "kids-studio",
    titel: "Kids Studio",
    opzet: "Woensdagmiddag, les van 1,5 uur, voorlopig per keer te boeken",
    voorWie:
      "Kinderen vanaf 8 jaar die zin hebben in een creatieve middag en willen leren werken met de naaimachine. We maken elke week een leuk project, zoals een scrunchie of een tasje, of we gaan upcyclen.",
    inbegrepen: "Gebruik van de naaimachine, basisstoffen en fournituren, limonade en een snackje.",
    alineas: [
      "Lijkt het je superleuk om je eigen spulletjes te maken op een echte naaimachine? Kom dan naar de Kids Studio! Ervaring is helemaal niet nodig. We werken op moderne naaimachines die vrij veilig zijn voor kinderen, onder andere omdat we de snelheid kunnen aanpassen. Er zijn maximaal zes plekken per les, zodat er genoeg aandacht is voor iedereen.",
      "Ik leg alles stap voor stap uit en bedenk elke week een leuk project, zoals een scrunchie, een tasje of een knuffel (soms verspreid over twee of drie lessen). Jij kiest zelf de mooiste kleuren en stofjes uit en neemt je creatie na afloop trots mee naar huis.",
      "De lessen zijn voorlopig per keer te boeken, zodat je kunt meedoen wanneer het jou uitkomt. Alle benodigdheden zijn er, maar heb je thuis een leuk stofje liggen waar je iets van wilt maken, neem dat dan vooral mee.",
    ],
  },
];

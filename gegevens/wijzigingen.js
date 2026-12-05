/* Wijzigingslogboek. Nieuwste onderaan. Dit is het archief dat de klant in het beheer ziet.
   Elke commit die iets zichtbaars verandert, krijgt één regel. Technische opruiming niet.
   d = datum (JJJJ-MM-DD), o = wat (kort), x = toelichting voor de klant in gewone taal,
   v = versiecode(s).
   De versiecode is pas na de commit bekend: zet eerst v: "10152f5" en vul bij de volgende
   commit de echte code in. Er staat dus hooguit één regel met "deze versie".
   Schrijf wat de klant nu ziet of kan, niet hoe het gemaakt is. Geen bestandsnamen. */
var WIJZIGINGEN = [
  { d: "2026-11-17", o: "Deze pagina staat klaar", x: "Hier beantwoord je onze vragen over je site. Je ziet ook wat er nog moet gebeuren voor boeken en betalen.", v: "56497e6" },
  { d: "2026-11-17", o: "De route in beeld", x: "Op het blad In beeld zie je de route als tekening: waar we nu zijn, wat er nog komt en wie aan zet is. De tekening volgt je vinkjes.", v: "e6b86ad" },
  { d: "2026-11-17", o: "Afspraken van 14 november", x: "Op het blad Afstemming staan de drie afspraken uit ons overleg van 14 november.", v: "94855e1" },
  { d: "2026-11-18", o: "Inloggen en berichten", x: "Je logt in met je eigen account. Wat je invult of afvinkt, wordt bewaard. Op het Overzicht kun je ons een bericht sturen.", v: "a1ce4a3" },
  { d: "2026-11-24", o: "Ontwerp lesblokken ter beoordeling", x: "Op het blad Beoordelen staat het ontwerp van de lesblokken, met je opmerkingen van 16 november verwerkt.", v: "cc87e1e 203d4f0" },
  { d: "2026-11-24", o: "Voorbeeld direct te openen", x: "Op het Overzicht en bij het onderdeel op Beoordelen staat nu een knop die het voorbeeld van de lesblokken opent.", v: "10152f5" },
  { d: "2026-11-28", o: "Vragen over accounts, mail en inloggen", x: "Op het blad Vragen staan zeven nieuwe vragen. Ze gaan over je mail, een reservekopie en hoe jij en je cursisten inloggen. Bij elke vraag staat waarvoor we het antwoord gebruiken.", v: "3f78c8a" },
  { d: "2026-11-28", o: "Voorstel voor de betaaldienst", x: "Op het blad Vragen staat ons voorstel voor de betaaldienst, met drie vragen. Ze gaan over je bank, over het voorstel zelf en over hoe vaak je het geld op je rekening wilt.", v: "e812645" },
  { d: "2026-12-01", o: "Vraag over kinderen per les", x: "Op het blad Vragen staat een nieuwe vraag bij Boeken en betalen: hoeveel kinderen één ouder mag aanmelden voor dezelfde les.", v: "48e9b05" },
  { d: "2026-12-01", o: "Ons overleg van 1 december en het blad Zo werkt je site", x: "Op het blad Afstemming staan de afspraken uit ons overleg. Wat nog openstaat, staat als vraag op het blad Vragen. Het stappenplan volgt nu twee mijlpalen, eerst de proefworkshop voor kinderen op 10 december en daarna betaald boeken. Wat je al afvinkte, blijft staan. Nieuw is het blad Zo werkt je site. Je klikt daar op een onderdeel voor uitleg, je ziet wat er klaar is en je rekent zelf uit wat betalen met iDEAL kost.", v: "55cd7f4" },
  { d: "2026-12-02", o: "Twee knoppen bijgewerkt", x: "Bij de vragen over inloggen in twee stappen en over Mollie verwijst een knop niet meer naar ons overleg, want dat is geweest.", v: "9e96d5c" },
  { d: "2026-12-02", o: "Drie documenten ter beoordeling", x: "Op het blad Beoordelen staan de verwerkersovereenkomst, de bijgewerkte privacyverklaring en een eerste versie van de voorwaarden voor online verkoop. Je leest de hele tekst op de pagina en geeft per document je oordeel. Op het blad Vragen staat een nieuwe vraag over afzeggen.", v: "2e869fb" },
  { d: "2026-12-02", o: "Vergelijking van de betaaldiensten", x: "Op het blad Zo werkt je site, bij Zo houden we je vaste lasten laag, klap je de vergelijking van acht betaaldiensten open. De kosten per maand lopen mee met de schuif voor het aantal betalingen.", v: "0691192" },
  { d: "2026-12-03", o: "Verwerkersovereenkomst bijgewerkt", x: "De bijlage van de verwerkersovereenkomst noemt nu de nieuwe plek van deze samenwerkpagina. Verder is er niets veranderd.", v: "be6a950" },
  { d: "2026-12-03", o: "Je antwoorden in de voorwaarden", x: "In de voorwaarden op het blad Beoordelen staat nu dat een cursist tot 24 uur voor de les kan afzeggen. In de inleiding staat ons advies over het nakijken van de voorwaarden.", v: "b1cc654" },
  { d: "2026-12-03", o: "Meer antwoorden verwerkt", x: "In de privacyverklaring staat nu dat je bij een account naam en adres bewaart, ook om iets per post te sturen. In de voorwaarden staat dat een ouder hooguit twee kinderen per les aanmeldt. Bij je andere antwoorden zie je op het blad Vragen wat we ermee doen.", v: "a141289" },
  { d: "2026-12-03", o: "Twee proefworkshops", x: "In het stappenplan staat nu dat er op 23 december twee gratis workshops van een uur zijn, om 10.00 en om 11.15 uur, elk met zes plekken. De wachtlijst komt na 10 december.", v: "0d53d7d" },
  { d: "2026-12-03", o: "Overzichtelijker menu", x: "Alle bladen staan nu in beeld, ook op een telefoon, zonder opzij te schuiven. In het menu komt ook een knop naar de demo van het boeken, zodra die online staat.", v: "2be7ed4" },
  { d: "2026-12-05", o: "Het boeken zelf proberen", x: "Met de knop Probeer het boeken in het menu open je een proefversie van het aanmelden voor de gratis workshop. Je maakt daar een account en meldt een kind aan, zoals een ouder dat straks doet. Bij Beheer in die proef staat waarmee je inlogt om het rooster te zien zoals jij het krijgt. Wat je in de proef invult, blijft in je eigen browser en komt nergens terecht.", v: "deze versie" }
];

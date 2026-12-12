/* Vragen voor de klant, per thema. Schrijfregels: zie docs/lessenlijst.md, deel B.
   id       vast en uniek, kleine letters, cijfers en streepjes. NOOIT wijzigen of hergebruiken:
            het antwoord van de klant hangt eraan.
   vraag    één vraag, korte zinnen.
   weten    wat we nu al weten (laat zien dat we ons huiswerk deden).
   waarom   waarvoor we het antwoord gebruiken.
   keuzes   knoppen; laat weg voor een open vraag. "Weet ik niet" en "Overslaan" staan er altijd bij.
   open     false = geen tekstveld.
   vervolgOp  id van de eerdere vraag, bij een vervolgvraag. */
var VRAGEN = {
  themas: [
    {
      id: "t-site", titel: "De site die nu live staat",
      uitleg: "Een punt van de site zoals hij nu is.",
      vragen: [
        {
          id: "v-btw", vraag: "Wat is je btw-identificatienummer?",
          weten: "Onderaan de site staan nu de plaats en je KvK-nummer. Een btw-nummer staat er nog niet.",
          waarom: "Dit nummer hoort op de site te staan. Het begint met NL en eindigt op B met twee cijfers. Je vindt het in Mijn Belastingdienst Zakelijk. Vul niet je omzetbelastingnummer in: dat is een ander nummer en dat hoort niet op een site.",
          keuzes: ["Ik vul het hieronder in", "Ik ben vrijgesteld van btw", "Dat moet ik navragen"]
        }
      ]
    },
    {
      id: "t-boeken", titel: "Boeken en betalen",
      uitleg: "De volgende stap is dat mensen op de site een les of strippenkaart boeken en betalen. Dit zijn de eerste vragen daarvoor. Er volgen er later meer.",
      vragen: [
        {
          id: "v-leslocatie", vraag: "Ligt de afspraak over je leslocatie vast?",
          weten: "Begin november schreef je dat de afspraak over de locatie nog niet vastlag en dat het rooster daarna zou volgen.",
          waarom: "Pas als dit vaststaat, kunnen we lessen op een dag en tijd zetten.",
          keuzes: ["Ja, het ligt vast", "Nog niet, wel bijna", "Nog niet, en ik weet niet wanneer", "Nee, het loopt anders"]
        },
        {
          id: "v-rooster", vraag: "Op welke dagen en tijden geef je les vanaf januari?",
          weten: "Je wilt drie keer per week lesgeven. De Kids Studio is op woensdagmiddag.",
          waarom: "Deze lessen komen in de agenda op de site. Mensen boeken daar een plek. Weet je het nog niet precies, schrijf dan op wat je al weet."
        },
        {
          id: "v-start", vraag: "Wanneer wil je het liefst dat het boeken opengaat?",
          weten: "Je twijfelde tussen half december en begin januari, omdat mensen het in december druk hebben.",
          waarom: "Dan weten wij waar we naartoe werken. Je kiest hier een wens, geen afspraak. Of het haalbaar is, hangt ook af van de andere stappen.",
          keuzes: ["In december", "Begin januari", "Dat weet ik nog niet"]
        },
        {
          id: "v-groep", vraag: "Hoeveel deelnemers passen er in één les?",
          weten: "In je intake staat maximaal acht. In je ondernemingsplan staat zeven.",
          waarom: "Is een les vol, dan sluit het boeken voor die les.",
          keuzes: ["Zeven", "Acht", "Dat verschilt per les"]
        },
        {
          id: "v-prijs-les", vraag: "Wat kost een losse les voor volwassenen?",
          weten: "Een vaste prijs hebben wij nog niet van je.",
          waarom: "Deze prijs komt op de site en in het betalen. Noem de prijs die je klant betaalt. Verschilt de prijs per les, schrijf dat er dan bij."
        },
        {
          id: "v-prijs-kaarten", vraag: "Wat kosten de strippenkaarten van vijf, acht en twaalf lessen?",
          weten: "Je wilt deze drie strippenkaarten aanbieden. Ze zijn een jaar geldig.",
          waarom: "Deze prijzen komen op de site en in het betalen. Noem de prijs die je klant betaalt."
        },
        {
          id: "v-kids", vraag: "Hoe boeken ouders de Kids Studio?",
          weten: "Op de site staat de Kids Studio nu zonder blokken. Eerder dacht je aan blokken van vier weken. De strippenkaart voor volwassenen geldt niet voor de Kids Studio.",
          waarom: "Hiervan hangt af wat ouders op de site kunnen kopen. Wil je het anders, schrijf dat dan in het tekstveld.",
          keuzes: ["Per losse les", "Per blok van vier weken", "Met een eigen strippenkaart voor kinderen"]
        },
        {
          id: "v-kids-max", vraag: "Hoeveel kinderen mag één ouder aanmelden voor dezelfde les?",
          weten: "De gratis proefworkshop voor kinderen heeft zes plekken. Zoals het nu gebouwd is, kan één ouder alle zes plekken boeken.",
          waarom: "Met een maximum houd je plek over voor meer gezinnen. Wil een ouder dan meer kinderen aanmelden, dan neemt die contact met je op. Dit geldt voor elke kinderles, niet alleen voor de proefworkshop.",
          keuzes: ["Hooguit twee kinderen", "Hooguit drie kinderen", "Geen maximum"]
        }
      ]
    },
    {
      id: "t-accounts", titel: "Accounts, mail en inloggen",
      uitleg: "Voor boeken en betalen leggen we vast van wie elk account is en wie waar in mag. Ons uitgangspunt is dat de accounts voor je site op jouw naam staan en dat wij toegang krijgen die jij kunt intrekken. In ons overleg van 1 december liepen we de accounts samen na. Wat we afspraken, staat op het blad Afstemming. Hieronder staan de keuzes die we daarvoor van jou vroegen. Je kiest hier een wens, geen afspraak.",
      vragen: [
        {
          id: "v-mailbox", vraag: "Zou je een eigen mailbox voor je info-adres willen?",
          weten: "Je info-adres van naaldenraad.nl heeft geen eigen mailbox. Wij noteerden bij de start dat je je mail graag als app op je telefoon wilt.",
          waarom: "Cursisten krijgen straks een bevestiging van hun boeking vanaf je info-adres. Een deel antwoordt daarop. Met een eigen mailbox lees en beantwoord je die mail als Naald&Raad, los van je privémail. Er hoort een vast bedrag per maand bij. Dat zoeken wij uit.",
          keuzes: ["Ja, als het bedrag meevalt", "Nee, dat hoeft niet"]
        },
        {
          id: "v-reservekopie", vraag: "Wil je een dagelijkse reservekopie van je gegevens, zodra er op je site betaald wordt?",
          weten: "De gegevens van je site staan in een database op jouw naam.",
          waarom: "Vanaf de eerste betaling staat daarin wie welke strippenkaart heeft en hoeveel lessen er nog op staan. Met een reservekopie per dag kunnen we bij een storing terug naar de stand van een eerdere dag. Wat daarna is geboekt, zoeken we dan met de hand terug. Er hoort een vast bedrag per maand bij.",
          keuzes: ["Ja, als het bedrag meevalt", "Nee, dat hoeft voor mij niet"]
        },
        {
          id: "v-inlogcode", vraag: "Wil je in het beheer van naaldenraad.nl inloggen in twee stappen?",
          weten: "In het beheer van naaldenraad.nl pas je je lessen en foto's aan. Je logt daar in met je e-mailadres en een wachtwoord.",
          waarom: "In dat beheer staan straks de namen en e-mailadressen van je cursisten en hun strippenkaarten. Bij inloggen in twee stappen is een wachtwoord alleen niet genoeg. Dat maakt het voor een ander veel moeilijker om binnen te komen. Jou kost het bij elke keer inloggen een extra stap, en je hebt je telefoon erbij nodig. Wat we doen als je telefoon zoek is, spreken we af voordat het aangaat. Dit moeten wij nog bouwen.",
          keuzes: ["Ja, dat wil ik", "Nee, liever zonder", "Leg het me eerst uit"]
        },
        {
          id: "v-beheer-wie", vraag: "Wie moet er straks in het beheer van naaldenraad.nl kunnen werken?",
          weten: "Voor zover wij weten geef je alle lessen zelf en heb je nog geen hulp.",
          waarom: "Komt er iemand bij die lesgeeft of je helpt, dan bepalen we wat die persoon mag zien. Een deelnemerslijst bekijken is iets anders dan alles kunnen aanpassen. Schrijf op wat die persoon gaat doen. Noem hier geen naam of e-mailadres.",
          keuzes: ["Alleen ik", "Ik en iemand die lesgeeft of helpt"]
        },
        {
          id: "v-cursist-toegang", vraag: "Is een persoonlijke link zonder wachtwoord goed voor je cursisten?",
          weten: "In ons voorstel kreeg een cursist na het boeken een mail met een persoonlijke link. In ons overleg van 1 december koos je voor een account met een wachtwoord.",
          waarom: "Met die link ziet een cursist haar lessen en haar strippenkaart. Zij kan er een les mee boeken, afzeggen of verzetten. Een wachtwoord hoeft zij niet te onthouden. Daar staat tegenover dat iemand die haar mail in handen krijgt hetzelfde kan. Betaalgegevens staan er niet achter. Het alternatief is dat een cursist elke keer inlogt. Dat is veiliger en kost haar elke keer een extra stap.",
          keuzes: ["Ja, een persoonlijke link is goed", "Nee, ik wil dat cursisten inloggen", "Ik beslis na het overleg"]
        },
        {
          id: "v-kind-naam", vraag: "Welke naam vult een ouder in bij een boeking voor de Kids Studio?",
          weten: "Bij een boeking vragen we één voornaam en een e-mailadres. Bij de Kids Studio is dat het e-mailadres van de ouder.",
          waarom: "Deze naam staat op jouw deelnemerslijst. Van kinderen bewaren we zo weinig mogelijk. Ons voorstel is dat de site verder niets van een kind vraagt. Wat je nog wilt weten, hoor je van de ouder zelf.",
          keuzes: ["De voornaam van het kind", "De naam van de ouder"]
        },
        {
          id: "v-agenda", vraag: "Gebruik je een agenda op je telefoon waarin je je lessen wilt zien?",
          weten: "Het rooster met de deelnemers per les komt in het beheer van naaldenraad.nl.",
          waarom: "Wil je de lestijden ook in je eigen agenda zien, dan kunnen wij dat later bouwen. Het zit niet in de eerste versie. Schrijf op welke agenda-app je gebruikt.",
          keuzes: ["Ja, dat wil ik later graag", "Nee, het rooster in het beheer is genoeg", "Ik gebruik geen agenda op mijn telefoon"]
        },
        {
          id: "v-mailadres-site", vraag: "Welk mailadres van naaldenraad.nl wil je gebruiken voor je cursisten en voor jezelf?",
          weten: "Je hebt nu een eigen mailbox bij Mijndomein. Je mail komt daar binnen en wordt ook nog doorgestuurd naar je Gmail.",
          waarom: "We willen je mail ook in het beheer van je site laten zien, naast de boekingen van een cursist, zodat je daar kunt antwoorden. De bevestigingen van boekingen gaan dan vanaf hetzelfde adres. Ons voorstel is het adres dat met info@ begint voor cursisten en ouders, en een adres dat met judith@ begint voor je eigen accounts en zakelijke post, allebei op naaldenraad.nl. Zo blijft de mail van cursisten bij elkaar en staan herstelmails van je accounts er niet tussen. Het kan ook met één adres.",
          keuzes: ["info@ voor cursisten en judith@ voor mezelf", "Alleen info@", "Alleen judith@", "Leg het me eerst uit"]
        },
        {
          id: "v-gmail-doorsturen", vraag: "Mag het doorsturen van je mail naar Gmail uit?",
          weten: "Je vroeg in je mail van 7 december of het doorsturen naar je Gmail uit kan, zodat je mail in een eigen inbox staat.",
          waarom: "Dat kan. Je leest je mail dan in de app van Mijndomein, of je voegt de mailbox als extra account toe aan Gmail of Outlook op je telefoon, zoals we eerder bespraken. Ons advies is het doorsturen pas uit te zetten als je de mailbox op je telefoon hebt staan, zodat je geen mail mist. Het uitzetten doe je zelf bij Mijndomein, of wij doen het samen met je.",
          keuzes: ["Ja, zet het samen met mij uit", "Ja, dat doe ik zelf", "Nee, laat het nog even aan"]
        }
      ]
    },
    {
      id: "t-betaaldienst", titel: "De betaaldienst kiezen",
      uitleg: "Wij hebben de betaaldiensten vergeleken die bij een eenmanszaak in Nederland passen. Ons voorstel is Mollie. Mollie rekent een klein vast bedrag per geslaagde betaling en niets per maand. Met vragen kun je er in het Nederlands terecht. Stripe is per betaling iets goedkoper, maar zegt geen hulp in het Nederlands toe. De diensten van banken rekenen meestal een vast bedrag per maand. Bij een klein aantal betalingen valt dat duurder uit. In ons overleg van 1 december hebben we de vergelijking samen besproken. Je voorkeur bleef Mollie. Met de drie vragen hieronder maken wij het voorstel af. Je kiest hier een wens, geen afspraak.",
      vragen: [
        {
          id: "v-bank", vraag: "Bij welke bank heb je je zakelijke rekening?",
          weten: "De betaaldienst maakt het geld over naar een zakelijke rekening op jouw naam. Bij welke bank die loopt, weten wij niet.",
          waarom: "Sommige banken hebben een eigen betaaldienst. Die werkt alleen met een rekening bij die bank. Bankier je daar, dan leggen wij die naast ons voorstel. Noem hier geen rekeningnummer.",
          keuzes: ["ING", "Rabobank", "ABN AMRO", "Een andere bank", "Ik heb nog geen zakelijke rekening"]
        },
        {
          id: "v-betaaldienst-keuze", vraag: "Kun je je vinden in Mollie als betaaldienst?",
          weten: "Het account bij de betaaldienst komt op jouw naam. Het geld gaat naar je eigen rekening. Wij kunnen niet bij het geld.",
          waarom: "Na je keuze vraag jij het account aan. Wij helpen je daarbij. Mollie controleert daarna je gegevens. Dat duurt volgens Mollie één tot tien werkdagen. Daarom starten we de aanvraag graag snel. Bij Stripe krijg je hulp mogelijk in het Engels. Is dat voor jou geen bezwaar, schrijf het dan in het tekstveld.",
          keuzes: ["Ja, Mollie is goed", "Ik wil eerst de vergelijking zien", "Ik heb zelf een andere voorkeur"]
        },
        {
          id: "v-uitbetaling", vraag: "Hoe vaak wil je het geld van je cursisten op je rekening krijgen?",
          weten: "Mollie maakt het geld standaard één keer per week over. Dat kost niets. Elke werkdag kan ook.",
          waarom: "Je stelt dit zelf in bij je account. Je kunt het later veranderen. Kies je voor elke werkdag, dan horen daar na een paar keer per maand kleine kosten bij. Wij zetten je keuze in de uitleg bij de aanvraag.",
          keuzes: ["Eén keer per week is prima", "Liever elke werkdag", "Dat maakt mij niet uit"]
        }
      ]
    },
    {
      id: "t-overleg-1dec", titel: "Open na ons overleg van 1 december",
      uitleg: "In ons overleg van 1 december bleven een paar punten open. Bij deze punten weet alleen jij het antwoord. Wat we wel afspraken, staat op het blad Afstemming. Je kiest hier een wens, geen afspraak.",
      vragen: [
        {
          id: "v-kvk-handelsnaam", vraag: "Staat Naald&Raad als handelsnaam in het KvK-register?",
          weten: "Je bedrijf staat op jouw naam. Volgens jou is Naald&Raad een paar weken geleden als extra handelsnaam opgegeven. Nagekeken is het nog niet.",
          waarom: "Mollie kijkt of de naam op je site past bij het register. Kijk het daarom na voordat je de aanvraag doet.",
          keuzes: ["Ja, ik heb het nagekeken", "Nee, het staat er nog niet", "Het staat er anders in"]
        },
        {
          id: "v-mollie-aanvraag", vraag: "Heb je de aanvraag bij Mollie al gestart?",
          weten: "In ons overleg bleef je voorkeur Mollie. Of de aanvraag al loopt, weten wij niet.",
          waarom: "Mollie controleert je gegevens. Dat duurt één tot tien werkdagen. Zonder account kan niemand op je site betalen.",
          keuzes: ["Ja, de aanvraag loopt", "Nog niet", "Ik wil er hulp bij"]
        },
        {
          id: "v-start-betaald", vervolgOp: "v-start", vraag: "Wanneer wil je dat betaald boeken opengaat?",
          weten: "In ons overleg van 1 december kozen we nog geen datum. Eerst komt de gratis proefworkshop voor kinderen, die vanaf 10 december te boeken is.",
          waarom: "Dan weten wij waar we na 10 december naartoe werken. Of het haalbaar is, hangt ook af van Mollie en de voorwaarden.",
          keuzes: ["Nog in december", "Begin januari", "Later in januari", "Dat weet ik nog niet"]
        },
        {
          id: "v-vakantieweken", vraag: "In welke weken geef je geen les?",
          weten: "Lessen in vakantieweken zet je voorlopig niet in de agenda. Welke weken dat zijn, spraken we nog niet af.",
          waarom: "Die weken zetten we niet open voor boeken. Noem de weken of de vakanties die je bedoelt."
        },
        {
          id: "v-workshop-tijd", vraag: "Hoe laat begint de proefworkshop voor kinderen op 23 december?",
          weten: "De workshop is gratis en heeft zes plekken. Een kinderles duurt anderhalf uur en begint op een heel of half uur.",
          waarom: "De tijd komt op de boekpagina. Die moet op 10 december klaarstaan. Weet je het nog niet, dan vul je de tijd later zelf in je beheer in.",
          keuzes: ["Ik vul de tijd hieronder in", "Dat zet ik later zelf in mijn beheer"]
        },
        {
          id: "v-een-aanmelding", vraag: "Gaat een les door als er maar één aanmelding is?",
          weten: "In de opstartfase gaan lessen in principe door. Bij twee aanmeldingen of minder mag je een les verplaatsen. Over één aanmelding twijfelde je nog.",
          waarom: "Dit komt in de voorwaarden. Een cursist weet dan vooraf waar die aan toe is.",
          keuzes: ["Ja, de les gaat door", "Nee, dan verplaats ik de les", "Dat beslis ik per les"]
        },
        {
          id: "v-plek-vrij", vraag: "Wil je dat cursisten een bericht krijgen als er een plek vrijkomt?",
          weten: "In ons overleg kwam dit idee op, zoals bij skilessen. Het hoort bij wat later kan.",
          waarom: "Dan weten wij of we er rekening mee houden bij het bouwen.",
          keuzes: ["Ja, graag later", "Nee, dat hoeft niet", "Dat weet ik nog niet"]
        },
        {
          id: "v-korting", vraag: "Hoeveel korting wil je geven bij de opening?",
          weten: "Er komt korting in procenten op een strippenkaart en korting op een losse les als iemand een vriendin meeneemt. De percentages liggen nog niet vast.",
          waarom: "Wij zetten de kortingen klaar in het boeken. Schrijf per actie op hoeveel procent je in gedachten hebt."
        },
        {
          id: "v-starttijd", vraag: "Mag een les ook op een kwartier beginnen?",
          weten: "Ons uitgangspunt is dat een les op een heel of half uur begint. In het overleg zei je ook dat het niet helemaal vrij hoeft.",
          waarom: "Dan weten we welke begintijden je in je beheer kunt kiezen.",
          keuzes: ["Alleen hele en halve uren", "Ook op het kwartier"]
        },
        {
          id: "v-voorwaarden-toets", vraag: "Wie laat je de voorwaarden voor online verkoop nakijken?",
          weten: "Drie punten vragen een toets. Het gaat om de bedenktijd bij een online gekochte strippenkaart, het vervallen van strippen na twaalf maanden, en wat iemand krijgt als een les wordt verplaatst of afgezegd.",
          waarom: "Dan weten we bij wie het voorstel langs moet voordat betaald boeken opengaat.",
          keuzes: ["Mijn brancheorganisatie", "Een jurist", "Dat weet ik nog niet"]
        },
        {
          id: "v-adresgegevens", vraag: "Mogen we bij een account naam en adres bewaren?",
          weten: "In ons overleg adviseerden wij dit, zodat er een adres is voor facturen. Je ging akkoord, maar nog niet helemaal zeker.",
          waarom: "In de privacyverklaring en de voorwaarden zetten we hoe we met deze gegevens omgaan en wanneer we ze verwijderen.",
          keuzes: ["Ja, naam en adres", "Nee, alleen naam en e-mailadres"]
        },
        {
          id: "v-gmail-tweestaps", vraag: "Zet je inloggen in twee stappen aan op je Gmail?",
          weten: "Met je Gmail kun je bij je accounts een nieuw wachtwoord aanvragen. Dit was een advies in ons overleg, nog geen afspraak.",
          waarom: "Komt iemand in je Gmail, dan kan die ook bij je andere accounts. Met inloggen in twee stappen is een wachtwoord alleen niet genoeg.",
          keuzes: ["Ja, dat doe ik", "Ik wil er hulp bij", "Liever niet"]
        },
        {
          id: "v-afzegtermijn", vraag: "Tot wanneer mag een cursist een les afzeggen en de strip terugkrijgen?",
          weten: "We spraken af dat wie op tijd afzegt de strip terugkrijgt, en wie te laat afzegt de strip kwijt is. Wat op tijd is, spraken we nog niet af.",
          waarom: "Dit komt in de voorwaarden op het blad Beoordelen. Het boeken laat afzeggen met teruggave toe tot dat moment.",
          keuzes: ["Tot 24 uur voor de les", "Tot 48 uur voor de les", "Tot een week voor de les", "Anders, ik schrijf het hieronder"]
        }
      ]
    },
    {
      id: "t-cursussen", titel: "Je cursusinformatie van 10 december",
      uitleg: "Je stuurde ons een document over je cursussen. De teksten staan nu op een nieuwe pagina Cursussen in de proefversie. Een paar dingen staan er nog niet in.",
      vragen: [
        {
          id: "v-cursustekst", vraag: "Kloppen de teksten op de pagina Cursussen?",
          weten: "We namen je teksten over en verbeterden alleen een paar taalfoutjes. De inhoud is van jou. Je vindt de pagina in de proefversie via Cursussen bovenaan.",
          waarom: "Deze teksten komen op de site. Mensen lezen daar wat een cursus inhoudt voordat ze boeken.",
          keuzes: ["Ja, zo is het goed", "Ik heb opmerkingen, zie hieronder"]
        },
        {
          id: "v-basiscursus-boeken", vraag: "Boeken mensen de basiscursus via de Volksuniversiteit Noordwijk?",
          weten: "Eind november schreef je dat de beginnerscursus onder de naam van de Volksuniversiteit loopt en dat boeken via hen gaat. In je nieuwe document staat dat niet meer.",
          waarom: "Op de pagina staat nu dat je deze cursus via de Volksuniversiteit boekt. Boeken mensen hem bij jou, dan zetten we hem in de agenda.",
          keuzes: ["Ja, via de Volksuniversiteit", "Nee, bij mij op de site", "Allebei"]
        },
        {
          id: "v-upcycle-plan", vraag: "Wanneer begint de upcycle-cursus en wat kost hij?",
          weten: "Het worden zes lessen van twee uur. Volgens je document moet de cursus nog worden ingepland.",
          waarom: "Dan zetten we hem als cursus in de agenda, net als Kleding herstellen. Weet je het nog niet, dan zetten we hem er later in."
        },
        {
          id: "v-kleding-opzet", vraag: "Hoe ziet de cursus Kleding herstellen eruit?",
          weten: "In de proefversie staat hij als zes lessen van twee uur, om de week op woensdagochtend. Je document noemt geen duur en geen aantal lessen.",
          waarom: "Dit staat op de pagina Cursussen en in de agenda.",
          keuzes: ["Zo klopt het", "Het is anders, zie hieronder"]
        },
        {
          id: "v-plekken-eigen-project", vraag: "Hoeveel mensen kunnen meedoen aan Werken aan je eigen project?",
          weten: "In je document staan zes naaimachines. In de agenda staat deze les nu met acht plekken. Bij de Kids Studio noem je zelf zes plekken.",
          waarom: "Is een les vol, dan sluit het boeken voor die les.",
          keuzes: ["Zes", "Acht, want sommigen nemen een eigen machine mee", "Anders, zie hieronder"]
        }
      ]
    },
    {
      id: "t-koppelen", titel: "Je mailbox en Mollie aan je site koppelen",
      uitleg: "Je hebt een mailbox bij Mijndomein en een account bij Mollie. Je site kan er nog niet bij. Daarvoor heeft de site het wachtwoord van je mailbox en een sleutel van Mollie nodig. Een sleutel is een lange code waarmee je site bij Mollie betalingen regelt. Mollie geeft je er twee, een om te testen en een voor echte betalingen, en de site gebruikt er één tegelijk. Schrijf een wachtwoord of sleutel nooit hier op en ook niet in een mail. Wij vragen je er nooit om, ook niet aan de telefoon. Ze komen in een afgesloten deel bij je eigen database te staan, waar ze daarna niet meer op het scherm te lezen zijn. Met de vier vragen hieronder weten wij wat er klaarstaat en hoe je het wilt doen.",
      vragen: [
        {
          id: "v-mollie-goedgekeurd", vervolgOp: "v-mollie-aanvraag", vraag: "Heeft Mollie je account helemaal goedgekeurd?",
          weten: "Je schreef dat het aanvragen van je account gelukt is. Of Mollie de controle van je gegevens heeft afgerond, weten wij niet.",
          waarom: "Echte betalingen kunnen pas na de goedkeuring. Vraagt Mollie nog iets van je, schrijf dan in het tekstveld waar het over gaat. Zet er geen nummers of gegevens van jezelf bij.",
          keuzes: ["Ja, alles is goedgekeurd", "Nee, Mollie vraagt nog iets", "Dat weet ik niet"]
        },
        {
          id: "v-mollie-ideal", vraag: "Staat iDEAL aan in je account bij Mollie?",
          weten: "Op je site betalen mensen met iDEAL. Bij Mollie zet je zelf aan welke manieren van betalen je aanbiedt. Mollie vraagt ook op welke website je betalingen ontvangt.",
          waarom: "Staat iDEAL uit, dan mislukt elke betaling op je site. Bij de website hoort naaldenraad.nl te staan. Weet je niet waar je dit vindt, dan kijken we er samen naar.",
          keuzes: ["Ja, iDEAL staat aan en mijn site staat erbij", "iDEAL staat aan, mijn site staat er nog niet bij", "iDEAL staat nog uit", "Ik weet niet waar ik dit vind"]
        },
        {
          id: "v-mailbox-inlog", vraag: "Met welk adres log je in bij je mailbox van Mijndomein?",
          weten: "Je hebt nu een adres dat met info@ begint en een adres dat met judith@ begint. Of dat twee mailboxen zijn of één mailbox met twee adressen, weten wij niet.",
          waarom: "De site leest en verstuurt de mail van cursisten via info@. Daarvoor logt de site in met het adres en het wachtwoord van die mailbox. Is het één mailbox met twee adressen, dan maken we eerst een eigen mailbox voor info@, zodat de site niet bij je eigen post kan. Schrijf hier alleen op met welk adres je inlogt, niet het wachtwoord.",
          keuzes: ["Met info@", "Met judith@", "Dat weet ik niet"]
        },
        {
          id: "v-koppelen-hoe", vraag: "Hoe wil je het wachtwoord en de sleutels in je database zetten?",
          weten: "Het gaat om het wachtwoord van je mailbox en de sleutel van Mollie. Wij willen ze niet per mail of bericht ontvangen en hoeven ze ook niet te zien.",
          waarom: "Het duurt ongeveer een half uur. Jij logt in bij Mollie en Mijndomein, en wij wijzen aan waar alles moet staan. Op het moment dat je het wachtwoord of de sleutel plakt, deel je je scherm even niet. Daarna doen we een testbetaling. Schrijf in het tekstveld welke dagen je passen.",
          keuzes: ["Samen in een videogesprek", "Samen bij mij aan tafel"]
        }
      ]
    }
  ]
};

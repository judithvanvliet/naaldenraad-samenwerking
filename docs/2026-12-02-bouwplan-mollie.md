# Bouwplan Mollie-betalingen en veiligheid boeken

Status: concept 2 december 2026, wacht op akkoord van John. Uitwerking van [het architectuurbesluit](2026-12-02-architectuurbesluit.md).
Nog niets gebouwd of gemigreerd.

## Wat we van Mollie weten (docs.mollie.com, gelezen 2-12-2026)

- Een iDEAL- of kaartbetaling verloopt bij Mollie na 15 minuten. Die termijn is vast per betaalmethode en niet in te stellen (`expiresAt` is alleen-lezen). Overboeking duurt dagen en valt daarom af.
- Statussen zijn `open`, `pending`, `authorized`, `paid`, `canceled`, `expired` en `failed`. De laatste vier zijn definitief.
- De webhook krijgt alleen `id=tr_...` binnen, zonder status en zonder handtekening. Mollie raadt aan de betaling altijd zelf op te halen. Mollie verwacht binnen 15 seconden een 200 en probeert het anders tien keer opnieuw, verspreid over ongeveer 26 uur. Ook terugbetalingen en terugboekingen (chargebacks) komen via de webhook binnen.
- Testmodus werkt met een `test_`-sleutel en een testbetaalscherm waarin je zelf de uitkomst kiest. Mollie roept geen localhost aan, dus voor een test van de webhook is een tunnel of een gehoste omgeving nodig.
- Niet gevonden in de docs en nog na te gaan bij het bouwen zijn de Idempotency-Key bij het aanmaken van een betaling en of je meerdere methoden in één aanroep kunt toestaan.

Gevolg voor ons ontwerp is dat de plek langer vastgehouden moet worden dan de 15 minuten van Mollie, omdat onze termijn al loopt voordat Mollie de betaling aanmaakt. Een betaling die toch na onze termijn binnenkomt, mag niet stil verdwijnen.

## Twee keuzes voor John

1. **Rate limiting.** Mijn advies is Turnstile op elke boeking plus een grens in de database van drie openstaande betalingen per e-mailadres, zonder IP-adressen. Dat past bij de lijn die we bij de nieuwsbrief al volgen. Een teller op gehasht IP-adres houdt meer tegen, maar dan verwerken we wel IP-gegevens en moet de privacyverklaring dat noemen.
2. **Testomgeving voor de webhook.** Mijn advies is eerst alles lokaal te bouwen en te testen met een nagebootste Mollie in de tests, en de echte Mollie-testmodus pas te doen als Judiths Mollie-account bestaat, via een tijdelijke tunnel naar de lokale stack. Een tweede Supabase-project kost geld en is pas nodig als Judith zelf wil proefdraaien.

## Stappen

### Stap 1. Migratie `20261202000100_mollie_betalingen.sql`

- `betalingen` krijgt `mollie_id` (uniek, mag leeg zolang de betaling nog niet bij Mollie bestaat) en `checkout_url`, zodat de bezoeker na een onderbreking verder kan met betalen.
- Twee statussen erbij. `betaald_na_verlopen` is voor geld dat binnenkomt nadat de plek is vrijgegeven, zodat Judith het in `/beheer` ziet en kan terugstorten. `teruggeboekt` is voor een chargeback.
- `verwerk_betaling` zet een te late betaling op `betaald_na_verlopen` in plaats van `verlopen` en accepteert ook de uitkomst `verlopen` van Mollie.
- De betaaltermijn gaat van 15 naar 20 minuten, met in het commentaar waarom die altijd langer moet zijn dan de vervaltijd bij Mollie.
- `boek_losse_les`, `koop_strippenkaart` en `boek_cursus` zijn daarna alleen nog aan te roepen door de service-rol en dus alleen via de Edge Function. Die functies krijgen ook de grens van drie openstaande betalingen per e-mailadres.
- Twee nieuwe functies, alleen voor de service-rol. `betaling_koppel_mollie` legt het Mollie-id en de betaallink vast en `betaling_verwerk_mollie` verwerkt een status op basis van het Mollie-id.
- `proef_betaling_afronden` gaat uit de database. Het nagebootste betalen komt in `supabase/proef/proefgegevens.sql`, dat alleen lokaal draait, zodat productie het nooit kan krijgen.
- `boek_strip` vergrendelt eerst de kaarten van de klant in een aparte opdracht en kiest daarna pas de kaart met saldo. Twee gelijktijdige boekingen kunnen dan niet allebei de laatste strip gebruiken.
- `boek_met_strip`, `zeg_boeking_af` en `verzet_boeking` blijven open voor bezoekers. Ze werken alleen met een geldige toegangscode en raken geen geld, dus een limiet voegt daar weinig toe. Ik leg die motivering vast in de migratie.
- De tests in `supabase/tests/boeken_regels.sql` krijgen er gevallen bij voor een te late betaling, een dubbele melding van Mollie, de grens van drie, de laatste strip en de gesloten rechten voor bezoekers.

### Stap 2. Edge Function `betaling-starten`

Zelfde opbouw als `aanmelden`, met origin-check, grens op de omvang, honeypot, validatie en Turnstile aan de serverkant. Daarna roept de functie met de service-rol de juiste boekfunctie aan, zodat plek en betaling in één transactie ontstaan. Het bedrag komt altijd uit de database.

Dan maakt de functie de betaling aan bij Mollie met het bedrag, een omschrijving zonder persoonsgegevens, alleen iDEAL (kaart als Judith dat ook wil), de terugkeerpagina `/boeken/betalen/<id>`, het webhookadres en het betaal-id als metadata. Mislukt dat, dan zet de functie de betaling op mislukt, zodat de plek meteen vrijkomt. De bezoeker krijgt de betaallink terug. Logs bevatten alleen foutcodes.

### Stap 3. Edge Function `mollie-webhook`

Leest alleen het `id`, controleert de vorm en haalt de betaling op bij Mollie met de geheime sleutel. Daarna vergelijkt de functie bedrag en metadata met onze eigen regel en vertaalt de status (`paid` wordt betaald, `canceled` afgebroken, `failed` mislukt en `expired` verlopen, terwijl `open`, `pending` en `authorized` niets veranderen). Een terugboeking zet de betaling op `teruggeboekt`.

Een onbekend id krijgt een 200 en verder niets. Gaat er bij ons iets mis, dan geeft de functie een 500, zodat Mollie het later opnieuw probeert. Alleen bij de eerste overgang naar betaald gaat de bevestigingsmail uit.

### Stap 4. Bevestigingsmail met de link naar Mijn lessen

Via Brevo, met de bestaande opzet van `bedankmail.ts`. De tekst schrijven John of Judith. Ik zet er een voorstel neer dat zij aanpassen. Zonder deze mail kan een klant op productie zijn lessen niet terugvinden, dus de stap hoort bij deze release.

### Stap 5. Frontend

- `Boeken.tsx` krijgt het Turnstile-blok en stuurt de bezoeker na het boeken door naar de betaalpagina van Mollie.
- `Betalen.tsx` vertrouwt nooit op de terugkeer van Mollie. Staat de betaling nog open, dan toont de pagina dat we op de bevestiging wachten, vraagt de status een paar minuten lang opnieuw op en biedt een knop om verder te gaan met betalen.
- De CSP hoeft niet te veranderen, omdat de bezoeker gewoon naar Mollie doorverwezen wordt.

### Stap 6. Signaal in `/beheer`

Een korte lijst van betalingen met `betaald_na_verlopen` of `teruggeboekt`, zodat Judith weet dat ze moet terugstorten of moet navragen. De rest van het beheer voor boeken en betalen werken we apart uit, zoals het besluit zegt.

### Stap 7. Configuratie en documentatie

- `config.toml` krijgt een blok voor elke nieuwe functie met `verify_jwt = false`.
- Nieuwe secrets zijn `MOLLIE_API_KEY` (eerst `test_`), `SITE_URL` en `MOLLIE_WEBHOOK_URL`. Ze komen nooit in de frontend.
- In de README komt een paragraaf over Mollie en de stappen die John op productie zelf uitvoert.

### Stap 8. Testen

Deno-tests voor de vertaling van statussen en de invoercontrole, de SQL-tests uit stap 1 en een lokale doorloop in de browser met de nagebootste betaling. Met Judiths testsleutel volgt later een echte ronde via de tunnel. Livegang gaat daarna alleen via de livegang-poort.

## Wat buiten de code geregeld moet worden

- Mollie-account op naam van Judith, met haar verificatie. John wordt beheerder.
- Mollie controleert de website. Daarvoor moeten de placeholders voor KvK-nummer en adres ingevuld zijn en moeten voorwaarden met prijzen en de regel over verzetten op de site staan.
- De privacyverklaring moet Mollie als verwerker noemen, met bewaartermijnen voor klanten en boekingen. Betaalgegevens vallen onder de fiscale bewaarplicht van zeven jaar.
- Back-ups vragen een betaald Supabase-plan. Dat is een besluit van Judith en John.
- De spelregels zijn nog niet getoetst op consumentenrecht.

## Volgorde

Stap 1 eerst, omdat de rest erop bouwt. Daarna stap 2 en 3 samen, dan 4 tot en met 7, en stap 8 loopt mee. Na elke stap laat ik de tests zien. Committen, pushen, `db push` en het deployen van functies gebeuren alleen na akkoord van John.

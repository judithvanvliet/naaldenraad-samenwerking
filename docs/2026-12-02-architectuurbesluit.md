# Architectuurbesluit Naald&Raad — boeken, betalen en beheer

Status: besluit 2 december 2026. Leidraad voor release boeken/betalen. Meld eerst waar bestaande code hiermee botst; pas niets ingrijpends aan zonder akkoord van John.

## Besluit

- **Bouwen:** Claude Code. Geen overstap naar Lovable.
- **Stack blijft:** Vite + React + TypeScript + Tailwind, Supabase (database, auth, Edge Functions), Netlify. Geen frameworkmigratie in deze release.
- **Betalingen:** Mollie, via Supabase Edge Functions.
- **Beheer:** John host en beheert. Accounts (domein, Netlify, Supabase, Mollie) op naam van Judith; John is beheerder.
- **Judith** past in `/beheer` zelf alles aan wat ze nodig heeft. Inhoud van dat beheer wordt apart met John uitgewerkt.

## Onderdelen (stand en richting)

1. Publieke site en nieuwsbrief — live (release 1).
2. Lesblokken en sitefoto's beheerbaar — release 2.
3. Boeken van lessen en cursussen — tijdslots, capaciteit, verzetten, kinderkaart (migraties 2026-11-26 t/m 2026-12-01).
4. Betalen bij boeking en later webshop — Mollie.
5. Klantdatabase — klanten, boekingen, bestellingen.
6. Webshop fournituren — later, aparte offerte.

## Datamodel

Bouw voort op de bestaande tabellen (`beheerders`, `aanmeldingen`, `lesblokken`, `sitefotos`, boeken-migraties). Voeg alleen toe wat ontbreekt; geen dubbele tabellen. Alle schemawijzigingen als migratie in de repo.

## Veiligheid (verplicht)

- Row Level Security op alle tabellen. Klant ziet alleen eigen data; beheerder beheert alles.
- Geen secrets in frontend. Mollie-key en service-role key alleen in Edge Function secrets.
- Mollie-webhook haalt de betaalstatus altijd opnieuw op bij Mollie. Nooit vertrouwen op de redirect.
- Inputvalidatie server-side. Rate limiting en Turnstile op boek-, aanmeld- en betaalendpoints.
- Dubbele boekingen voorkomen: plaatsen reserveren in één database-transactie.
- Logging zonder persoonsgegevens of keys. AVG: privacyverklaring bijwerken (Mollie als verwerker), bewaartermijnen, verwijderverzoek.
- Livegang alleen via de livegang-poort.

## Beheer en overdraagbaarheid

- Code in GitHub; Judith kan als eigenaar worden toegevoegd.
- Mollie testmodus voor de testomgeving.
- Database-backups aan.

## Open punten

- Inhoud en schermen van `/beheer` voor boeken en betalen.
- Annulerings- en terugbetaalbeleid (deels vastgelegd: verplaatsen zonder terugbetalen).
- Later te besluiten: SEO van de React-SPA. Prerendering of overstap naar Astro alleen als vindbaarheid tegenvalt. Curatorbesluit.

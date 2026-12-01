# Back-up van de database

Elke nacht maakt `.github/workflows/nachtelijke-backup.yml` een export van de database, versleutelt die met een publieke GPG-sleutel en zet hem op een opslagplek buiten deze repo. Alleen wie de bijbehorende privésleutel heeft, kan de export openen. Is er sinds de vorige nacht niets veranderd, dan wordt er niets geüpload.

## Wat erin zit

- De gegevens in de schema's `public` en `privaat`: lessen, boekingen, profielen en kinderen.
- De accounts (`auth.users` en `auth.identities`), zodat ouders na een herstel met hun eigen wachtwoord kunnen inloggen.
- Het schema ter controle. Bij een herstel komt de structuur uit `supabase/migrations`.
- Per tabel het aantal rijen, om een herstel tegen te controleren.

De foto's in Supabase Storage zitten er niet in. Die staan ook in de bronbestanden van de site of bij Judith.

## Aanzetten (eenmalig)

1. Wie mag herstellen, maakt een sleutelpaar: `gpg --quick-gen-key "Naald&Raad back-up" default default never`. Zet de publieke sleutel in de repo als `scripts/backup/publieke-sleutel.asc` met `gpg --armor --export "Naald&Raad back-up"`. De privésleutel blijft bij de eigenaar, met een reservekopie op een andere plek. Zonder die sleutel is elke back-up waardeloos.
2. Repo-secret `BACKUP_DB_URL`: de verbindingsreeks van de **session pooler** uit Supabase (Connect → Session pooler), met het databasewachtwoord. De directe verbinding werkt niet vanaf GitHub, want die is alleen IPv6.
3. Repo-secret `RCLONE_CONFIG`: de inhoud van een `rclone.conf` voor de opslagplek (bijvoorbeeld een Dropbox- of Google Drive-map). Maak die lokaal met `rclone config`.
4. Repo-variabele `BACKUP_DOEL`, bijvoorbeeld `dropbox:NaaldEnRaad-backup`.
5. Repo-variabele `BACKUP_AAN` = `true`. Start de eerste run met de hand (Actions → Nachtelijke back-up → Run workflow).

Exports ouder dan 30 dagen worden verwijderd. Omdat er alleen bij een wijziging een nieuw bestand komt, blijft de laatste export altijd staan, ook na een stille maand.

## Herstellen of een hersteltest doen

Nooit rechtstreeks op de productiedatabase; het script weigert dat ook.

1. Maak een lege Supabase-omgeving: een nieuw project, of lokaal `npx supabase start`.
2. Zet de structuur erop met `npx supabase db push` (of lokaal `db reset`) en maak de tabellen leeg die de seed vult.
3. Haal de export op en draai, met de privésleutel in je eigen GPG-sleutelring:
   `DOEL_DB_URL=postgresql://... bash scripts/backup/herstel.sh naaldenraad-JJJJ-MM-DD.tar.gz.gpg`
4. Het script meldt `Herstel geslaagd: alle N tellingen gelijk.` of laat de verschillen zien.

Lokaal op Windows (Git Bash met Docker) geef je `PG_NETWORK=bridge` mee en gebruik je `host.docker.internal` als host.

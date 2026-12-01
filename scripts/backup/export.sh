#!/usr/bin/env bash
# Nachtelijke export van de Naald&Raad-database, versleuteld met de publieke sleutel van de beheerder.
# Geen modelaanroepen: dit script kost per run geen tokens. Uploaden gebeurt alleen als de data veranderd is.
#
# Nodig (omgeving):
#   DB_URL            Postgres-verbinding (sessie-pooler van Supabase, met wachtwoord). Alleen als secret.
#   GPG_PUBLIEKE_SLEUTEL  pad naar de publieke GPG-sleutel (.asc) van wie mag herstellen. Niet geheim.
#   UITMAP            map waarin het versleutelde bestand komt (standaard ./export)
#   VORIGE_HASH       (optioneel) sha256 van de vorige export; gelijk = niets te doen
# Uitvoer: $UITMAP/naaldenraad-<datum>.tar.gz.gpg en $UITMAP/laatste.sha256
# Exitcode 0 = klaar of niets veranderd; anders mislukt (de Action meldt dat dan).
set -euo pipefail

: "${DB_URL:?DB_URL ontbreekt}"
: "${GPG_PUBLIEKE_SLEUTEL:?GPG_PUBLIEKE_SLEUTEL ontbreekt}"
UITMAP="${UITMAP:-./export}"
PG_IMAGE="${PG_IMAGE:-postgres:17}"
DATUM="$(date -u +%Y-%m-%d)"
WERK="$(mktemp -d)"
trap 'rm -rf "$WERK"' EXIT
mkdir -p "$UITMAP"

# Op Windows (Git Bash) het pad omzetten en msys-padconversie uitzetten; op Linux verandert er niets.
MOUNT="$(command -v cygpath >/dev/null 2>&1 && cygpath -w "$WERK" || echo "$WERK")"
pg() { MSYS_NO_PATHCONV=1 docker run --rm --network "${PG_NETWORK:-host}" -e PGCONNECT_TIMEOUT=30 -v "$MOUNT:/w" "$PG_IMAGE" "$@"; }

# Schema is ter controle; bij herstel is de bron de map supabase/migrations in de repo.
pg pg_dump "$DB_URL" --schema-only --no-owner --no-privileges --schema=public --schema=privaat -f /w/schema.sql
# Data: eigen schema's plus de accounts. Foto's in de opslag zitten hier niet in (zie README in deze map).
# Twee aparte dumps: met --table erbij negeert pg_dump --schema. Accounts eerst, want profielen verwijzen ernaar.
pg pg_dump "$DB_URL" --data-only --no-owner --no-privileges --table=auth.users --table=auth.identities -f /w/data_auth.sql
pg pg_dump "$DB_URL" --data-only --no-owner --no-privileges --schema=public --schema=privaat -f /w/data_eigen.sql
cat "$WERK/data_auth.sql" "$WERK/data_eigen.sql" > "$WERK/data.sql"
# Tellingen om een herstel tegen te controleren.
pg psql "$DB_URL" -At -F $'\t' -c "
  select format('%s.%s', table_schema, table_name),
         (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int
  from information_schema.tables
  where (table_schema = 'public' and table_type = 'BASE TABLE') or (table_schema = 'auth' and table_name in ('users', 'identities'))
  order by 1" > "$WERK/tellingen.tsv"

# pg_dump zet per run een willekeurige \restrict-sleutel in de dump; die telt niet mee voor "veranderd".
HASH="$(grep -v -E '^.(un)?restrict ' "$WERK/data.sql" | sha256sum | cut -d' ' -f1)"
if [ -n "${VORIGE_HASH:-}" ] && [ "$HASH" = "$VORIGE_HASH" ]; then
  echo "Data ongewijzigd sinds de vorige export; niets te uploaden."
  echo "$HASH" > "$UITMAP/laatste.sha256"
  exit 0
fi

tar -C "$WERK" -czf "$WERK/export.tar.gz" schema.sql data.sql tellingen.tsv
export GNUPGHOME="$WERK/gnupg"; mkdir -p "$GNUPGHOME"; chmod 700 "$GNUPGHOME" 2>/dev/null || true
gpg --batch --quiet --import "$GPG_PUBLIEKE_SLEUTEL"
ONTVANGER="$(gpg --batch --with-colons --list-keys | awk -F: '/^fpr:/ {print $10; exit}')"
gpg --batch --yes --trust-model always --encrypt --recipient "$ONTVANGER" \
  --output "$UITMAP/naaldenraad-$DATUM.tar.gz.gpg" "$WERK/export.tar.gz"
echo "$HASH" > "$UITMAP/laatste.sha256"
echo "Export klaar: naaldenraad-$DATUM.tar.gz.gpg ($(wc -l < "$WERK/tellingen.tsv") tabellen geteld)."

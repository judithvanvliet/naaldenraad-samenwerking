#!/usr/bin/env bash
# Zet een versleutelde export terug in een LEGE testomgeving en controleert de tellingen.
# Nooit tegen productie draaien: het script weigert als DOEL_DB_URL de productie-ref bevat.
#
# Werkwijze bij een echt herstel of een hersteltest:
#   1. Nieuwe of lege Supabase-omgeving; daarop eerst alle migraties uit supabase/migrations (db push / db reset).
#   2. Dit script: ontsleutelen (privésleutel in de eigen GPG-sleutelring), data laden, tellingen vergelijken.
#
# Gebruik: DOEL_DB_URL=postgresql://... scripts/backup/herstel.sh naaldenraad-2026-12-02.tar.gz.gpg
set -euo pipefail

BESTAND="${1:?geef het .tar.gz.gpg-bestand mee}"
: "${DOEL_DB_URL:?DOEL_DB_URL ontbreekt}"
PG_IMAGE="${PG_IMAGE:-postgres:17}"
case "$DOEL_DB_URL" in *fprvnkfniglemacptxtw*) echo "Weigert: dit is de productiedatabase." >&2; exit 2;; esac

WERK="$(mktemp -d)"
trap 'rm -rf "$WERK"' EXIT
gpg --batch --yes --quiet --decrypt --output "$WERK/export.tar.gz" "$BESTAND"
tar -C "$WERK" -xzf "$WERK/export.tar.gz"

# Op Windows (Git Bash) het pad omzetten en msys-padconversie uitzetten; op Linux verandert er niets.
MOUNT="$(command -v cygpath >/dev/null 2>&1 && cygpath -w "$WERK" || echo "$WERK")"
pg() { MSYS_NO_PATHCONV=1 docker run --rm -i --network "${PG_NETWORK:-host}" -v "$MOUNT:/w" "$PG_IMAGE" "$@"; }

# Triggers en foreign keys tijdelijk uit tijdens het laden: anders maakt de registratietrigger dubbele profielen.
{ echo "set session_replication_role = replica;"; cat "$WERK/data.sql"; } | pg psql "$DOEL_DB_URL" -q -v ON_ERROR_STOP=1 > /dev/null

pg psql "$DOEL_DB_URL" -At -F $'\t' -c "
  select format('%s.%s', table_schema, table_name),
         (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from %I.%I', table_schema, table_name), false, true, '')))[1]::text::int
  from information_schema.tables
  where (table_schema = 'public' and table_type = 'BASE TABLE') or (table_schema = 'auth' and table_name in ('users', 'identities'))
  order by 1" > "$WERK/na_herstel.tsv"

if diff -u "$WERK/tellingen.tsv" "$WERK/na_herstel.tsv"; then
  echo "Herstel geslaagd: alle $(wc -l < "$WERK/tellingen.tsv") tellingen gelijk."
else
  echo "Herstel wijkt af (zie verschillen hierboven)." >&2
  exit 1
fi

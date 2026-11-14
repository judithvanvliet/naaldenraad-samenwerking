#!/usr/bin/env bash
# Zet de twee startfoto's van de fotostrook in de bucket lesfotos, onder de paden uit migratie 20261114000200_sitefotos.sql.
# Eenmalig, vóór die migratie. Lokaal:   bash scripts/startfotos.sh
#                                   Productie: bash scripts/startfotos.sh --remote   (alleen na akkoord John)
set -euo pipefail
cd "$(dirname "$0")/.."
DOEL="${1:-}"
npx supabase --experimental storage cp src/assets/foto-les.webp  ss:///lesfotos/5f0d7a10-0000-4000-8000-000000000001.webp --content-type image/webp --cache-control "max-age=300" $DOEL
npx supabase --experimental storage cp src/assets/foto-werk.webp ss:///lesfotos/5f0d7a10-0000-4000-8000-000000000002.webp --content-type image/webp --cache-control "max-age=300" $DOEL
echo "Startfoto's staan in de bucket."

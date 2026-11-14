#!/usr/bin/env bash
# Rooktest direct na Make public (livegang-poort punt 10). Alleen veilige verzoeken:
# geen enkel verzoek komt door Turnstile, dus er komt geen rij bij en er gaat geen mail uit.
# Gebruik: bash scripts/rooktest.sh
# De echte inschrijving (rij + bedankmail) doe je daarna met de hand op https://naaldenraad.nl.
set -uo pipefail

SITE="https://naaldenraad.nl"
FUNCTIE="https://fprvnkfniglemacptxtw.supabase.co/functions/v1/aanmelden"
fouten=0

check() { # naam verwacht werkelijk
  if [ "$2" = "$3" ]; then echo "OK    $1 ($3)"; else echo "FOUT  $1: verwacht $2, kreeg $3"; fouten=$((fouten + 1)); fi
}

post() { # origin body -> http-code
  curl -sS -o /dev/null -w "%{http_code}" --max-time 30 -X POST "$FUNCTIE" \
    -H "Origin: $1" -H "Content-Type: application/json" -d "$2"
}

# Site en pagina's
check "home"            200 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 $SITE/)"
check "privacy"         200 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 $SITE/privacy)"
check "beheer"          200 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 $SITE/beheer)"
check "logo voor mail"  200 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 $SITE/mail/logo-naaldenraad.png)"

# Functie
GELDIG='{"voornaam":"Rooktest","email":"rooktest@example.com","interesses":[],"toestemming":true,"token":"ongeldig"}'
check "preflight eigen origin"   204 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 -X OPTIONS $FUNCTIE -H "Origin: $SITE" -H 'Access-Control-Request-Method: POST')"
check "vreemde origin"           403 "$(post https://voorbeeld.invalid "$GELDIG")"
check "GET niet toegestaan"      405 "$(curl -sS -o /dev/null -w '%{http_code}' --max-time 30 $FUNCTIE -H "Origin: $SITE")"
check "kapotte JSON"             400 "$(post $SITE '{kapot')"
check "foute invoer (geen vinkje)" 400 "$(post $SITE '{"voornaam":"A","email":"a@example.com","interesses":[],"toestemming":false,"token":"x"}')"
check "interesse te lang"       400 "$(post $SITE '{"voornaam":"A","email":"a@example.com","interesses":["xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"],"toestemming":true,"token":"x"}')"
check "honeypot: doet alsof"     200 "$(post $SITE '{"website":"http://spam.example","voornaam":"Bot","email":"bot@example.com"}')"
check "ongeldig Turnstile-token" 400 "$(post $SITE "$GELDIG")"

echo
if [ "$fouten" -eq 0 ]; then
  echo "Alles OK. Draai nu livegang_check.py en doe de echte inschrijving met de hand."
else
  echo "$fouten fout(en). Livegang-poort: teaserblok terugzetten en opnieuw deployen."
  exit 1
fi

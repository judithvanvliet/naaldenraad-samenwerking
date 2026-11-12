# naaldenraad.nl – release 1

Landingspagina en nieuwsbriefinschrijving voor Naald&Raad (naailessen in Noordwijk, Judith van Vliet).
Stack: Vite + React + TypeScript + Tailwind (Lovable-structuur), Supabase (database, auth, Edge Function),
Cloudflare Turnstile, hosting op Netlify.

Repo: `judithvanvliet/naaldenraad` (privé, eigendom Judith). `JonsTankesmed` heeft schrijfrechten.

| Pad | Wat |
|---|---|
| `/` | Landingspagina met startscherm (alleen eerste bezoek) en aanmeldformulier |
| `/privacy` | Privacyverklaring (**CONCEPT** tot Judith akkoord geeft) |
| `/beheer` | Beheer voor Judith: magic link, aantal, lijst, CSV, verwijderen (noindex) |

## Lokaal starten

Benodigd: Node 20+, Docker Desktop.

```bash
npm install
npx supabase start          # lokale database + auth + mailbox (poorten 553xx)
npx supabase status -o env  # toont lokale URL en anon-key
```

Maak `.env.local` (staat in `.gitignore`) op basis van `.env.example`:

```
VITE_SUPABASE_URL=http://127.0.0.1:55321
VITE_SUPABASE_ANON_KEY=<ANON_KEY uit supabase status>
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA   # Cloudflare-testsleutel: altijd geslaagd
```

En `supabase/functions/.env` (ook genegeerd) met het Cloudflare-testgeheim:

```
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
```

Daarna:

```bash
npx supabase functions serve --env-file supabase/functions/.env
npm run dev                 # http://localhost:8080
```

Inloglinks voor `/beheer` komen lokaal binnen in Mailpit: http://127.0.0.1:55324.
De lokale testbeheerder is `test-beheerder@example.test` (`supabase/seed.sql`). Maak die gebruiker aan via
de Auth-admin-API of Studio; signups staan uit.

## Productie: Supabase (project van Judith, regio eu-west-1, Ierland)

Alle stappen hieronder voert John zelf uit. Sleutels nooit in code, repo of chat.

```bash
npx supabase login
npx supabase link --project-ref fprvnkfniglemacptxtw
npx supabase db push --remote                          # migraties in supabase/migrations (zonder --remote: lokale stack)
npx supabase secrets set TURNSTILE_SECRET_KEY=<TURNSTILE_SECRET_KEY>
npx supabase functions deploy aanmelden --no-verify-jwt
```

`SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY` zijn in Edge Functions automatisch beschikbaar; die hoef je niet te zetten.

Judith als beheerder (SQL-editor in het dashboard, adres in kleine letters):

```sql
insert into public.beheerders (email) values ('<gmail-adres-judith>');
```

### Dashboardinstellingen (niet via migratie te zetten)

1. **Authentication → Sign In / Providers → User Signups**: *Allow new users to sign up* **uit**.
2. **Authentication → Sign In / Providers → Email**: aan. Wachtwoorden niet gebruiken; inloggen gaat met magic link.
3. **Authentication → URL Configuration**
   - Site URL: `https://naaldenraad.nl`
   - Redirect URLs: `https://naaldenraad.nl/beheer`, `https://www.naaldenraad.nl/beheer`
     (optioneel tijdelijk de Netlify-URL, bijv. `https://<site>.netlify.app/beheer`).
4. **Authentication → Users → Add user → Send invitation / Create new user**: Judiths Gmail-adres aanmaken
   (nodig omdat signups uit staan).
5. **Authentication → Emails → Magic link**: onderwerp en tekst in het Nederlands, bijv. "Inloggen bij Naald&Raad".
6. **Advisors → Security Advisor**: draaien na `db push`. Verwacht: één melding *RLS enabled, no policy* op
   `beheerders`; dat is bewust (alleen de service-rol mag die tabel lezen).
7. Optioneel: eigen SMTP (bijv. via info@naaldenraad.nl) zodat inlogmails niet van Supabase komen en de
   standaardlimiet van enkele mails per uur vervalt.

## Productie: Cloudflare Turnstile

Cloudflare-dashboard (account Judith) → Turnstile → *Add widget*:
- Hostnames: `naaldenraad.nl`, `www.naaldenraad.nl` (en tijdelijk de Netlify-URL indien gewenst).
- Mode: *Managed*.
- Site key → Netlify-variabele `VITE_TURNSTILE_SITE_KEY`.
- Secret key → alleen via `supabase secrets set TURNSTILE_SECRET_KEY=…`.

## Deploy naar Netlify

Netlify (account Judith) → *Add new site → Import from Git* → GitHub-repo kiezen.

| Instelling | Waarde |
|---|---|
| Build command | `npm run build` |
| Publish directory | `dist` |
| Node | 20 (staat in `netlify.toml`) |

Environment variables (Site configuration → Environment variables), alleen publieke waarden:

| Variabele | Waarde |
|---|---|
| `VITE_SUPABASE_URL` | `https://fprvnkfniglemacptxtw.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | anon/publishable key uit Supabase → Project Settings → API |
| `VITE_TURNSTILE_SITE_KEY` | site key uit Cloudflare Turnstile |

`netlify.toml` regelt:
- SPA-redirect `/* → /index.html (200)`, zodat `/beheer` en `/privacy` direct werken.
- Security-headers: CSP (inclusief Turnstile en `*.supabase.co`), `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy`, `X-Frame-Options`, HSTS.
- `X-Robots-Tag: noindex` en `no-store` op `/beheer`.

De CSP staat al op dit ene project (`https://fprvnkfniglemacptxtw.supabase.co`). Wissel je van project, pas dan ook `connect-src` in `netlify.toml` aan.

Stand 12-11-2026: project `naaldenraad` in team Naald&Raad, gekoppeld aan `judithvanvliet/naaldenraad` (main),
eerste deploy geslaagd op `https://naaldenraad.netlify.app`. Netlify maakt nieuwe projecten standaard **Private**
(bezoekers zonder Netlify-login krijgen 401). Zet bij livegang *Project overview → Make public*.
Laat bij `VITE_*`-variabelen *Contains secret values* uit: het zijn publieke waarden en de secret-scan zou de build
anders stoppen.

Let op: de Edge Function accepteert alleen verzoeken vanaf `https://naaldenraad.nl`, `https://www.naaldenraad.nl`
en localhost. Op een `*.netlify.app`-preview werkt het formulier dus niet. Dat is bewust.

## DNS bij Mijndomein (nameservers blijven bij Mijndomein)

### Eerst: mail regelen (vóór het omzetten van de A-records)

Stand 12-11-2026, gecontroleerd via openbare DNS:
- `naaldenraad.nl` heeft **geen MX-record**.
- `@`, `mail` en `smtp` wijzen naar Mijndomein-webhosting (`213.249.67.10`, AAAA `2a01:448:2001::10`). Op dat
  adres reageren poort 465 en 587 niet.
- SPF: `v=spf1 a mx include:spf.mijndomeinhosting.nl -all`.

Zonder MX probeert een verzender het A-record van het domein. Als `@` naar Netlify gaat, kan mail aan
info@naaldenraad.nl dus wegvallen. Doe daarom eerst dit:

1. Mijndomein-klantpaneel → E-mail: controleer of er een mailbox info@naaldenraad.nl bestaat; maak hem anders aan.
2. Controleer dat Mijndomein daarbij een **MX-record** aanmaakt (DNS-instellingen). Zet er anders zelf een met de
   waarde die Mijndomein opgeeft.
3. Stuur een testmail naar info@naaldenraad.nl en controleer dat die binnenkomt.
4. Noteer de **SMTP-host** uit de mailbox-instellingen. Die is nodig voor custom SMTP in Supabase
   (Authentication → Emails → SMTP Settings: afzender en gebruikersnaam `info@naaldenraad.nl`, poort 465).
   Pas daarna is de Nederlandse magic-link-mail in te stellen.
5. Controleer het SPF-record na de omzetting. Het `a`-mechanisme wijst dan naar Netlify; laat `include:` voor
   Mijndomein staan.

### Daarna: website naar Netlify

In Netlify: *Domain management → Add a domain* → `naaldenraad.nl`, primair domein = `naaldenraad.nl`.
Daarna bij Mijndomein → DNS-instellingen:

| Type | Naam | Waarde |
|---|---|---|
| A | `@` | `75.2.60.5` (Netlify load balancer; controleer de waarde die Netlify toont) |
| CNAME | `www` | `<site-naam>.netlify.app` |

Bestaande A-/AAAA-records voor `@` en `www` die naar Mijndomein-hosting wijzen verwijderen. Laat ook de
AAAA-record niet staan, anders gaat IPv6-verkeer nog naar de oude hosting. MX-records (zie hierboven) **niet**
aanraken. Netlify regelt daarna automatisch het Let's Encrypt-certificaat en
de doorverwijzing van `www` naar het hoofddomein.

## Continuïteit (Supabase free pauzeert na ± 7 dagen zonder activiteit)

1. **GitHub Action** `.github/workflows/supabase-ping.yml`: elke maandag één `rpc/ping` (raakt geen tabellen).
   Zet in GitHub → Settings → Secrets and variables → Actions:
   - `SUPABASE_URL` = `https://fprvnkfniglemacptxtw.supabase.co`
   - `SUPABASE_ANON_KEY` = de publieke anon-key
   Test met *Actions → Supabase wekelijkse ping → Run workflow*.
   GitHub schakelt geplande workflows uit na 60 dagen zonder repo-activiteit; daarom ook punt 2.
2. **Externe uptime-monitor** (gratis, bijv. UptimeRobot of Better Stack), met mailmelding naar John:
   - Monitor A, HTTP(s): `https://naaldenraad.nl`, elke 5 minuten.
   - Monitor B, keyword: `https://fprvnkfniglemacptxtw.supabase.co/rest/v1/rpc/ping?apikey=<ANON_KEY>`,
     sleutelwoord `true`, elke 12–24 uur (lokaal getest: GET geeft `true`). Dit houdt ook de database
     wakker. Controleer na het aanmaken dat de monitor groen wordt.
3. **Maandelijkse back-up**: Judith downloadt in `/beheer` de CSV en bewaart die.

## Checklist voor John

- [x] GitHub-repo (privé) op Judiths account, JonsTankesmed als collaborator, historie gepusht.
- [ ] Supabase: link, `db push`, secret zetten, functie deployen (zie boven).
- [ ] Supabase-dashboard: signups uit, URL-configuratie, Judith als gebruiker, NL-mailtekst.
- [ ] Judiths Gmail-adres in `public.beheerders`.
- [ ] Security Advisor draaien en meldingen oplossen of motiveren.
- [ ] Turnstile-widget met hostnames; site key in Netlify.
- [x] Netlify-site koppelen, env-variabelen zetten, deploy controleren.
- [ ] Netlify-project op *Make public* zetten bij livegang.
- [ ] Mailbox en MX-record voor info@naaldenraad.nl bij Mijndomein; SMTP-host noteren.
- [ ] Custom SMTP in Supabase en Nederlandse magic-link-mail.
- [ ] DNS bij Mijndomein (pas na MX); https op `naaldenraad.nl` en `www`.
- [ ] GitHub-secrets voor de ping-Action; workflow handmatig één keer draaien.
- [ ] Uptime-monitor A en B aanmaken.
- [ ] Testaanmelding op productie, Judith ziet die in `/beheer`, CSV, verwijderen.
- [ ] Placeholders vervangen (zie hieronder); CONCEPT-blok uit `/privacy` halen na akkoord.
- [ ] Testdata verwijderen vóór livegang; livegang-poort doorlopen.

## Checklist voor Judith

- [ ] Vestigingsadres voor de site (thuisadres of ander adres) en KvK-nummer.
- [ ] Btw-id alleen als je btw-plichtig bent.
- [ ] Foto's: één van jezelf, twee van les/werk (anders blijven het neutrale vlakken).
- [ ] Akkoord op de tekst "Over Judith".
- [ ] Privacyverklaring lezen en goedkeuren.
- [ ] Eerste keer inloggen op `/beheer` met je Gmail-adres.
- [ ] Maandelijks: CSV downloaden als back-up.
- [ ] Afmeldingen per mail: aanmelding in `/beheer` verwijderen. Gegevens uiterlijk 2 jaar na laatste contact verwijderen.

## Placeholders (niets verzonnen)

| Placeholder | Waar | Vervangen door |
|---|---|---|
| `[ADRES]` | `src/lib/inhoud.ts` → `BEDRIJF.vestigingsadres` (footer en privacy) | Vestigingsadres van Judith |
| `[KVK]` | `src/lib/inhoud.ts` → `BEDRIJF.kvk` (footer en privacy) | KvK-nummer |
| `[FOTO les aan de naaitafel]` | `src/lib/inhoud.ts` → `FOTOS.les` | Foto in `src/assets/`, import en `src` invullen |
| `[FOTO detail van eigen werk]` | `src/lib/inhoud.ts` → `FOTOS.werk` | idem |
| `[FOTO Judith]` | `src/lib/inhoud.ts` → `FOTOS.judith` | idem |
| CONCEPT-blok | `src/pages/Privacy.tsx` | Weghalen na akkoord Judith |

Zolang een foto ontbreekt, toont de site een neutraal vlak in huisstijl. De placeholdertekst is alleen in
ontwikkelmodus zichtbaar.

## Beveiliging in het kort

- Frontend kent alleen `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` en `VITE_TURNSTILE_SITE_KEY`.
- RLS op alle tabellen. `anon` heeft geen rechten op `aanmeldingen` of `beheerders`.
- Lezen en verwijderen alleen als `auth.jwt()->>'email'` in `beheerders` staat.
- Insert en update alleen via de Edge Function (service-rol), na Turnstile, honeypot en validatie.
- Geen IP-adressen. Logs bevatten alleen foutcodes.
- Toestemmingsversie wordt per aanmelding opgeslagen (`TOESTEMMING_VERSIE` in de functie). Verhoog die bij
  een inhoudelijke wijziging van de toestemmingstekst of privacyverklaring.

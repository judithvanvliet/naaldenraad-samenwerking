-- Openingsacties (migratie 20261210000100): kaart van drie lessen, eenmalige procentkorting op een strippenkaart,
-- en een kortingscode voor een volgende losse les na een betaalde losse les.
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/kortingsacties.sql
begin;

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

create or replace function pg_temp.faalt(q text, code text, wat text) returns void language plpgsql as $$
declare v_detail text; v_state text;
begin
  begin
    execute q;
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail, v_state = returned_sqlstate;
    if v_detail = code or v_state = code then raise notice 'OK %', wat; return; end if;
    raise exception 'MISLUKT: % (kreeg % / %)', wat, v_state, v_detail;
  end;
  raise exception 'MISLUKT: % (geen fout)', wat;
end $$;

create or replace function pg_temp.bedrag(b uuid) returns integer language sql as
  $f$ select bedrag_cent from public.betalingen where id = b $f$;
create or replace function pg_temp.los(les uuid, naam text, adres text, code text default null) returns uuid language sql as
  $f$ select (public.boek_losse_les(les, naam, adres, code) ->> 'betaling_id')::uuid $f$;
create or replace function pg_temp.kaart(soort uuid, naam text, adres text) returns uuid language sql as
  $f$ select (public.koop_strippenkaart(soort, naam, adres) ->> 'betaling_id')::uuid $f$;

-- Boeken kan alleen met een account (migratie 20261216000100): geef iedereen die hier boekt er een.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
  select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', adres, now(),
         '{"voornaam":"Test","achternaam":"Proef","telefoon":"0612345678","privacy_versie":"test"}'
  from unnest(array['ans@example.test', 'bo@example.test', 'cas@example.test', 'dien@example.test', 'eef@example.test', 'fee@example.test', 'gijs@example.test', 'hen@example.test', 'ivo@example.test', 'jet@example.test', 'kim@example.test', 'x@example.test']) adres;

update public.boek_instellingen set proefmodus = false;
update public.kortingsacties set aan = false, tot = null;

insert into public.lessoorten (id, naam, doelgroep, strip_geldig, prijs_cent, max_deelnemers) values
  ('00000000-0000-0000-0000-00000000fa01', 'Korting volwassenen', 'volwassenen', true, 3500, 8),
  ('00000000-0000-0000-0000-00000000fa02', 'Korting goedkoop', 'volwassenen', true, 1200, 8);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers) values
  ('00000000-0000-0000-0000-00000000fb01', '00000000-0000-0000-0000-00000000fa01', now() + interval '7 days', 8),
  ('00000000-0000-0000-0000-00000000fb02', '00000000-0000-0000-0000-00000000fa01', now() + interval '14 days', 8),
  ('00000000-0000-0000-0000-00000000fb03', '00000000-0000-0000-0000-00000000fa02', now() + interval '14 days', 8),
  ('00000000-0000-0000-0000-00000000fb04', '00000000-0000-0000-0000-00000000fa01', now() + interval '21 days', 8);
insert into public.kaartsoorten (id, naam, doelgroep, strippen, prijs_cent, alleen_bij_actie) values
  ('00000000-0000-0000-0000-00000000fc05', 'Korting kaart 5', 'volwassenen', 5, 15500, false),
  ('00000000-0000-0000-0000-00000000fc03', 'Korting actiekaart 3', 'volwassenen', 3, 9900, true),
  ('00000000-0000-0000-0000-00000000fc13', 'Korting kids actiekaart 3', 'kinderen', 3, 7900, true);

create temp table t (naam text primary key, id uuid) on commit drop;

-- ============ Alles uit: gewone prijzen, geen actiekaarten, geen code ============
select pg_temp.verwacht(not exists (select 1 from jsonb_array_elements(public.boek_aanbod() -> 'kaarten') k
                                    where (k ->> 'id') like '%fc03' or (k ->> 'id') like '%fc13'),
  'actiekaarten staan niet in het aanbod als de actie uit is');
select pg_temp.verwacht(public.boek_aanbod() -> 'acties' = '{"eigen": [], "kaart_drie": null, "tweede_les": null, "strip_procent": null}'::jsonb,
  'het aanbod noemt geen lopende acties');
select pg_temp.faalt($q$select pg_temp.kaart('00000000-0000-0000-0000-00000000fc03', 'Ans', 'ans@example.test')$q$,
  'kaart_onbekend', 'een actiekaart is niet te kopen als de actie uit is');
insert into t values ('k_uit', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Ans', 'ans@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'k_uit')) = 15500, 'zonder actie de volle kaartprijs');
insert into t values ('l_uit', pg_temp.los('00000000-0000-0000-0000-00000000fb01', 'Ans', 'ans@example.test'));
select privaat.verwerk_betaling((select id from t where naam = 'l_uit'), 'betaald');
select pg_temp.verwacht(not exists (select 1 from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'l_uit')),
  'zonder actie levert een betaalde les geen code op');

-- ============ Acties aan ============
update public.kortingsacties set aan = true;
select pg_temp.verwacht((public.boek_aanbod() -> 'acties' -> 'strip_procent' ->> 'procent')::int = 15
  and (public.boek_aanbod() -> 'acties' -> 'tweede_les' ->> 'korting_cent')::int = 1500
  and public.boek_aanbod() -> 'acties' -> 'kaart_drie' is not null, 'het aanbod noemt de drie lopende acties');
select pg_temp.verwacht((select count(*) from jsonb_array_elements(public.boek_aanbod() -> 'kaarten') k
                         where (k ->> 'actie')::boolean) = 2, 'beide actiekaarten staan in het aanbod');

-- Kaart van drie: actieprijs, geen procentkorting erbovenop.
insert into t values ('k3', pg_temp.kaart('00000000-0000-0000-0000-00000000fc03', 'Bo', 'bo@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'k3')) = 9900, 'actiekaart van drie kost de actieprijs zonder extra korting');
insert into t values ('k3k', pg_temp.kaart('00000000-0000-0000-0000-00000000fc13', 'Bo', 'bo@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'k3k')) = 7900, 'kids actiekaart van drie kost de actieprijs');
select privaat.verwerk_betaling((select id from t where naam = 'k3'), 'betaald');
select privaat.verwerk_betaling((select id from t where naam = 'k3k'), 'afgebroken');

-- Procentkorting: één keer per e-mailadres, ook als de eerste betaling nog openstaat.
insert into t values ('kp1', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Bo', 'bo@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'kp1')) = 13175
  and (select korting = 'strip_procent' and korting_cent = 2325 from public.betalingen where id = (select id from t where naam = 'kp1')),
  '15% korting op een gewone kaart: 155,00 wordt 131,75');
select pg_temp.verwacht(public.betaling_bekijken((select id from t where naam = 'kp1')) ->> 'omschrijving' like '%openingskorting 23,25 euro%',
  'de omschrijving (en dus Mollie en de factuur) noemt de korting');
insert into t values ('kp2', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Bo', 'BO@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'kp2')) = 15500, 'een tweede kaart op hetzelfde adres krijgt geen korting meer');
-- Mislukt de eerste, dan mag de korting opnieuw.
select privaat.verwerk_betaling((select id from t where naam = 'kp1'), 'mislukt');
insert into t values ('kp3', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Bo', 'bo@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'kp3')) = 13175, 'na een mislukte betaling geldt de korting weer');
select privaat.verwerk_betaling((select id from t where naam = 'kp3'), 'betaald');
select privaat.verwerk_betaling((select id from t where naam = 'kp2'), 'afgebroken');
insert into t values ('kp4', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Bo', 'bo@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'kp4')) = 15500, 'na een betaalde kaart met korting geen tweede korting');
select privaat.verwerk_betaling((select id from t where naam = 'kp4'), 'afgebroken');
-- Ans kocht eerder zonder korting: zij heeft hem nog tegoed.
select privaat.verwerk_betaling((select id from t where naam = 'k_uit'), 'afgebroken');
insert into t values ('kp5', pg_temp.kaart('00000000-0000-0000-0000-00000000fc05', 'Ans', 'ans@example.test'));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'kp5')) = 13175, 'wie eerder zonder korting kocht, krijgt hem nog');
select privaat.verwerk_betaling((select id from t where naam = 'kp5'), 'afgebroken');

-- ============ Tweede les: code na betaling ============
insert into t values ('l1', pg_temp.los('00000000-0000-0000-0000-00000000fb01', 'Cas', 'cas@example.test'));
select pg_temp.verwacht(public.betaling_bekijken((select id from t where naam = 'l1')) -> 'kortingscode' = 'null'::jsonb,
  'zolang er niet betaald is, is er geen code');
select privaat.verwerk_betaling((select id from t where naam = 'l1'), 'betaald');
insert into t select 'code', id from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'l1');
select pg_temp.verwacht((select code ~ '^[A-HJ-NP-Z2-9]{8}$' and korting_cent = 1500 and geldig_tot > now() + interval '89 days'
                         from public.kortingscodes where id = (select id from t where naam = 'code')),
  'na betaling een code van acht tekens, 15 euro, 90 dagen geldig');
select pg_temp.verwacht(public.betaling_bekijken((select id from t where naam = 'l1')) -> 'kortingscode' ->> 'code'
  = (select code from public.kortingscodes where id = (select id from t where naam = 'code')), 'het betaalscherm toont de code');

-- Een vriendin gebruikt de code, met spaties en kleine letters.
insert into t values ('l2', pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Dien', 'dien@example.test',
  lower(substr((select code from public.kortingscodes where id = (select id from t where naam = 'code')), 1, 4)) || ' '
  || substr((select code from public.kortingscodes where id = (select id from t where naam = 'code')), 5)));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'l2')) = 2000, 'met de code kost de les 15 euro minder');
select pg_temp.faalt(format($q$select pg_temp.los('00000000-0000-0000-0000-00000000fb04', 'Cas', 'cas@example.test', %L)$q$,
  (select code from public.kortingscodes where id = (select id from t where naam = 'code'))),
  'code_gebruikt', 'een code die al in een betaling zit, wordt geweigerd');
-- Afgebroken: de code komt vrij en Cas gebruikt hem zelf.
select privaat.verwerk_betaling((select id from t where naam = 'l2'), 'afgebroken');
select pg_temp.verwacht((select gebruikt_door_betaling_id is null from public.kortingscodes where id = (select id from t where naam = 'code')),
  'na een afgebroken betaling is de code weer vrij');
insert into t values ('l3', pg_temp.los('00000000-0000-0000-0000-00000000fb04', 'Cas', 'cas@example.test',
  (select code from public.kortingscodes where id = (select id from t where naam = 'code'))));
select privaat.verwerk_betaling((select id from t where naam = 'l3'), 'betaald');
select pg_temp.verwacht(not exists (select 1 from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'l3')),
  'een les die met een code is betaald, levert geen nieuwe code op');
select pg_temp.faalt(format($q$select pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Eef', 'eef@example.test', %L)$q$,
  (select code from public.kortingscodes where id = (select id from t where naam = 'code'))),
  'code_gebruikt', 'een betaalde code is op');
select pg_temp.faalt($q$select pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Eef', 'eef@example.test', 'ZZZZZZZZ')$q$,
  'code_onbekend', 'een onbekende code wordt geweigerd');

-- Verlopen openstaande betaling houdt de code niet vast.
insert into t values ('l4', pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Fee', 'fee@example.test'));
select privaat.verwerk_betaling((select id from t where naam = 'l4'), 'betaald');
insert into t select 'code2', id from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'l4');
insert into t values ('l5', pg_temp.los('00000000-0000-0000-0000-00000000fb01', 'Gijs', 'gijs@example.test',
  (select code from public.kortingscodes where id = (select id from t where naam = 'code2'))));
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select id from t where naam = 'l5');
insert into t values ('l6', pg_temp.los('00000000-0000-0000-0000-00000000fb04', 'Hen', 'hen@example.test',
  (select code from public.kortingscodes where id = (select id from t where naam = 'code2'))));
select pg_temp.verwacht((select status from public.betalingen where id = (select id from t where naam = 'l5')) = 'verlopen'
  and pg_temp.bedrag((select id from t where naam = 'l6')) = 2000, 'een verlopen betaling wordt afgesloten en de code gaat naar de nieuwe');
-- Mollie betaalt toch nog voor de verlopen betaling: de code blijft bij de nieuwe.
update public.betalingen set mollie_id = 'tr_kortingtest5', bedrag_cent = bedrag_cent where id = (select id from t where naam = 'l5');
select public.betaling_verwerk_mollie('tr_kortingtest5', 'betaald', 2000);
select pg_temp.verwacht((select gebruikt_door_betaling_id from public.kortingscodes where id = (select id from t where naam = 'code2'))
  = (select id from t where naam = 'l6'), 'een late betaling neemt de code niet terug');

-- Goedkope les en verlopen code.
select privaat.verwerk_betaling((select id from t where naam = 'l6'), 'afgebroken');
select pg_temp.faalt(format($q$select pg_temp.los('00000000-0000-0000-0000-00000000fb03', 'Ivo', 'ivo@example.test', %L)$q$,
  (select code from public.kortingscodes where id = (select id from t where naam = 'code2'))),
  'code_niet_bruikbaar', 'een les die niet duurder is dan de korting, neemt geen code');
update public.kortingscodes set geldig_tot = now() - interval '1 second' where id = (select id from t where naam = 'code2');
select pg_temp.faalt(format($q$select pg_temp.los('00000000-0000-0000-0000-00000000fb04', 'Ivo', 'ivo@example.test', %L)$q$,
  (select code from public.kortingscodes where id = (select id from t where naam = 'code2'))),
  'code_verlopen', 'een verlopen code wordt geweigerd');

-- Bevestiging via Mollie geeft de code mee voor de mail.
insert into t values ('l7', pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Jet', 'jet@example.test'));
update public.betalingen set mollie_id = 'tr_kortingtest7' where id = (select id from t where naam = 'l7');
select pg_temp.verwacht(public.betaling_verwerk_mollie('tr_kortingtest7', 'betaald', 3500) -> 'kortingscode' ->> 'code' ~ '^[A-HJ-NP-Z2-9]{8}$',
  'de bevestiging voor de mail bevat de nieuwe code');

-- ============ Einddatum en uitzetten ============
update public.kortingsacties set tot = (now() at time zone 'Europe/Amsterdam')::date - 1;
select pg_temp.verwacht(public.boek_aanbod() -> 'acties' = '{"eigen": [], "kaart_drie": null, "tweede_les": null, "strip_procent": null}'::jsonb,
  'na de laatste dag lopen de acties niet meer');
update public.kortingsacties set tot = (now() at time zone 'Europe/Amsterdam')::date;
select pg_temp.verwacht(public.boek_aanbod() -> 'acties' -> 'kaart_drie' is not null, 'op de laatste dag loopt de actie nog');
update public.kortingsacties set aan = false, tot = null where id = 'tweede_les';
insert into t values ('l8', pg_temp.los('00000000-0000-0000-0000-00000000fb02', 'Kim', 'kim@example.test',
  (select code from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'l7'))));
select pg_temp.verwacht(pg_temp.bedrag((select id from t where naam = 'l8')) = 2000, 'een uitgegeven code werkt nog als de actie uit is');

-- ============ Rechten ============
set local role anon;
select pg_temp.faalt($q$select * from public.kortingscodes$q$, '42501', 'bezoekers lezen geen kortingscodes');
select pg_temp.faalt($q$update public.kortingsacties set aan = true$q$, '42501', 'bezoekers zetten geen actie aan');
select pg_temp.faalt($q$select public.boek_losse_les('00000000-0000-0000-0000-00000000fb02', 'X', 'x@example.test', null)$q$,
  '42501', 'bezoekers boeken niet rechtstreeks met een code');
reset role;
set local role authenticated;
select pg_temp.verwacht((select count(*) from public.kortingsacties) = 0, 'een account dat geen beheerder is, ziet geen acties');
reset role;

rollback;

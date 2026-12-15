-- Overleg Judith 15-12 (migratie 20261215000100): cursusteksten, cursus aanpassen, eigen acties, mail aan deelnemers, klantkaart.
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/overleg_judith.sql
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
    raise exception 'MISLUKT: % (kreeg % / % / %)', wat, v_state, v_detail, sqlerrm;
  end;
  raise exception 'MISLUKT: % (geen fout)', wat;
end $$;

-- Boeken kan alleen met een account (migratie 20261216000100): geef iedereen die hier boekt er een.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
  select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', adres, now(),
         '{"voornaam":"Test","achternaam":"Proef","telefoon":"0612345678","privacy_versie":"test"}'
  from unnest(array['oj-ans@example.test', 'oj-bep@example.test', 'oj-cor@example.test', 'oj-dia@example.test', 'oj-eef@example.test', 'oj-fie@example.test', 'oj-gea@example.test', 'oj-hes@example.test']) adres;

update public.boek_instellingen set proefmodus = false;
update public.kortingsacties set aan = false, tot = null;
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000aa001', 'oj-beheer@example.test', now()),
  ('00000000-0000-0000-0000-0000000aa002', 'oj-gast@example.test', now());
insert into public.beheerders (email) values ('oj-beheer@example.test');
insert into public.lessoorten (id, naam, doelgroep, strip_geldig, prijs_cent, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000ab001', 'OJ les', 'volwassenen', true, 3500, 8),
  ('00000000-0000-0000-0000-0000000ab002', 'OJ cursus', 'volwassenen', false, 3500, 8);
insert into public.cursussen (id, naam, prijs_cent) values ('00000000-0000-0000-0000-0000000ac001', 'OJ cursus', 18500);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers, cursus_id) values
  ('00000000-0000-0000-0000-0000000ad001', '00000000-0000-0000-0000-0000000ab001', now() + interval '7 days', 8, null),
  ('00000000-0000-0000-0000-0000000ad002', '00000000-0000-0000-0000-0000000ab001', now() + interval '14 days', 8, null),
  ('00000000-0000-0000-0000-0000000ad003', '00000000-0000-0000-0000-0000000ab002', now() + interval '8 days', 8, '00000000-0000-0000-0000-0000000ac001'),
  ('00000000-0000-0000-0000-0000000ad004', '00000000-0000-0000-0000-0000000ab002', now() + interval '15 days', 8, '00000000-0000-0000-0000-0000000ac001');
insert into public.kaartsoorten (id, naam, doelgroep, strippen, prijs_cent) values
  ('00000000-0000-0000-0000-0000000ae005', 'OJ kaart 5', 'volwassenen', 5, 15500);
create temp table t (naam text primary key, id uuid) on commit drop;
create or replace function pg_temp.b(n text) returns public.betalingen language sql as
  $f$ select p.* from public.betalingen p join t on t.id = p.id where t.naam = n $f$;

-- ============ Eigen acties ============
insert into t values ('vol', (public.boek_losse_les('00000000-0000-0000-0000-0000000ad001', 'Ans', 'oj-ans@example.test') ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('vol')).bedrag_cent = 3500 and (pg_temp.b('vol')).korting is null, 'zonder actie de volle prijs');
insert into public.eigen_acties (id, naam, geldt_voor, procent, korting_cent, tot, aan) values
  ('00000000-0000-0000-0000-0000000af001', 'Voorjaar', 'losse_les', 20, null, current_date + 7, true),
  ('00000000-0000-0000-0000-0000000af002', 'Klein', 'losse_les', null, 300, current_date + 7, true),
  ('00000000-0000-0000-0000-0000000af003', 'Verlopen', 'losse_les', 50, null, current_date - 2, true),
  ('00000000-0000-0000-0000-0000000af004', 'Uit', 'losse_les', 50, null, current_date + 7, false),
  ('00000000-0000-0000-0000-0000000af005', 'Te veel', 'losse_les', null, 3500, current_date + 7, true),
  ('00000000-0000-0000-0000-0000000af006', 'Cursusactie', 'cursus', null, 2500, current_date + 7, true),
  ('00000000-0000-0000-0000-0000000af007', 'Kaartactie', 'strippenkaart', 10, null, current_date + 7, true);
select pg_temp.verwacht(jsonb_array_length(public.boek_aanbod() -> 'acties' -> 'eigen') = 5, 'het aanbod noemt alleen acties die aan staan en niet voorbij zijn');
insert into t values ('les', (public.boek_losse_les('00000000-0000-0000-0000-0000000ad001', 'Bep', 'oj-bep@example.test') ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('les')).bedrag_cent = 2800 and (pg_temp.b('les')).korting_cent = 700 and (pg_temp.b('les')).actie_id = '00000000-0000-0000-0000-0000000af001',
  'de actie met de meeste korting geldt, en een korting van de hele prijs telt niet mee');
select pg_temp.verwacht(public.betaling_bekijken((select id from t where naam = 'les')) ->> 'omschrijving' = 'OJ les (Voorjaar, korting 7,00 euro)', 'de omschrijving noemt de actie');
insert into t values ('cursus', (public.boek_cursus('00000000-0000-0000-0000-0000000ac001', 'Cor', 'oj-cor@example.test') ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('cursus')).bedrag_cent = 16000 and (pg_temp.b('cursus')).korting = 'eigen_actie', 'actie op een cursus');
insert into t values ('kaart', (public.koop_strippenkaart('00000000-0000-0000-0000-0000000ae005', 'Dia', 'oj-dia@example.test') ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('kaart')).bedrag_cent = 13950 and (pg_temp.b('kaart')).korting = 'eigen_actie', 'actie op een strippenkaart');
update public.kortingsacties set aan = true where id = 'strip_procent';
insert into t values ('kaart2', (public.koop_strippenkaart('00000000-0000-0000-0000-0000000ae005', 'Eef', 'oj-eef@example.test') ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('kaart2')).bedrag_cent = 13175 and (pg_temp.b('kaart2')).korting = 'strip_procent' and (pg_temp.b('kaart2')).actie_id is null,
  'openingskorting van 15% wint van een eigen actie van 10%, ze tellen niet op');
-- Betaald met een eigen actie: de code voor een volgende les komt er gewoon.
update public.kortingsacties set aan = true where id = 'tweede_les';
select privaat.verwerk_betaling((select id from t where naam = 'les'), 'betaald');
select pg_temp.verwacht(exists (select 1 from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'les')), 'een les met een eigen actie levert een code op');
insert into t values ('code', (public.boek_losse_les('00000000-0000-0000-0000-0000000ad002', 'Fie', 'oj-fie@example.test',
  (select code from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'les'))) ->> 'betaling_id')::uuid);
select pg_temp.verwacht((pg_temp.b('code')).bedrag_cent = 2000 and (pg_temp.b('code')).korting = 'tweede_les' and (pg_temp.b('code')).actie_id is null,
  'een code met meer korting gaat voor de actie en ze tellen niet op');
update public.eigen_acties set procent = 60 where naam = 'Voorjaar';
select privaat.verwerk_betaling((select id from t where naam = 'vol'), 'betaald');
select pg_temp.faalt(format('select public.boek_losse_les(%L, %L, %L, %L)', '00000000-0000-0000-0000-0000000ad002', 'Gea', 'oj-gea@example.test',
  (select code from public.kortingscodes where bron_betaling_id = (select id from t where naam = 'vol'))), 'code_niet_nodig', 'een code wordt niet verspild als de actie meer geeft');
select pg_temp.faalt($q$delete from public.eigen_acties where id = '00000000-0000-0000-0000-0000000af001'$q$, '23503', 'een gebruikte actie kan niet weg');
select pg_temp.faalt($q$insert into public.eigen_acties (naam, geldt_voor, procent, korting_cent, tot) values ('Beide', 'cursus', 10, 500, current_date)$q$, '23514', 'procent en bedrag tegelijk kan niet');

-- ============ Als gast: alleen zichtbare teksten, verder niets ============
set local role anon;
select pg_temp.verwacht((select count(*) from public.cursusteksten) = (select count(*) from public.cursusteksten where zichtbaar) and (select count(*) from public.cursusteksten) > 0,
  'een bezoeker leest alleen zichtbare cursusteksten');
select pg_temp.faalt($q$update public.cursusteksten set titel = 'x'$q$, '42501', 'een bezoeker wijzigt geen teksten');
select pg_temp.faalt($q$select * from public.eigen_acties$q$, '42501', 'een bezoeker leest de actietabel niet');
select pg_temp.faalt($q$select public.beheer_klantkaart('oj-bep@example.test')$q$, '42501', 'een bezoeker mag de klantkaart niet aanroepen');
select pg_temp.faalt($q$select public.beheer_accounts()$q$, '42501', 'een bezoeker mag de accounts niet opvragen');
reset role;

-- ============ Ingelogd zonder beheer ============
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000aa002","email":"oj-gast@example.test","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.verwacht((select count(*) from public.eigen_acties) = 0, 'een gewoon account ziet geen acties');
select pg_temp.faalt($q$select public.beheer_klantkaart('oj-bep@example.test')$q$, 'geen_beheerder', 'klantkaart alleen voor beheerders');
select pg_temp.faalt($q$select public.beheer_mail_afzenders()$q$, 'geen_beheerder', 'afzenders alleen voor beheerders');
select pg_temp.faalt($q$select public.beheer_accounts()$q$, 'geen_beheerder', 'accounts alleen voor beheerders');
select pg_temp.faalt($q$select public.beheer_cursussen()$q$, 'geen_beheerder', 'cursussen beheren alleen voor beheerders');
select pg_temp.faalt($q$select public.beheer_cursus_opslaan('00000000-0000-0000-0000-0000000ac001', 'X', '', 100, 8)$q$, 'geen_beheerder', 'cursus opslaan alleen voor beheerders');
select pg_temp.faalt($q$select public.beheer_les_mail_klaarzetten('00000000-0000-0000-0000-0000000ad001', 'Hoi')$q$, 'geen_beheerder', 'deelnemers mailen alleen voor beheerders');
with w as (update public.cursusteksten set titel = 'gekaapt' returning 1) select pg_temp.verwacht((select count(*) from w) = 0, 'een gewoon account wijzigt geen teksten');
select pg_temp.faalt($q$insert into public.eigen_acties (naam, geldt_voor, procent, tot) values ('Gratis', 'cursus', 90, current_date)$q$, '42501', 'een gewoon account maakt geen actie');
reset role;

-- ============ Als beheerder ============
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000aa001","email":"oj-beheer@example.test","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.verwacht(exists (select 1 from public.cursusteksten where not zichtbaar), 'de beheerder ziet ook verborgen teksten');
with w as (update public.cursusteksten set titel = 'Nieuwe titel' where id = 'kids-studio' returning 1) select pg_temp.verwacht((select count(*) from w) = 1, 'de beheerder wijzigt een tekst');
insert into public.eigen_acties (naam, geldt_voor, procent, tot) values ('Zomer', 'cursus', 10, current_date + 30);
select pg_temp.verwacht(exists (select 1 from jsonb_array_elements(public.beheer_cursussen()) c where c ->> 'naam' = 'OJ cursus' and (c ->> 'bezet')::int = 1 and (c ->> 'plekken')::int = 8),
  'het beheer toont plekken en deelnemers van de cursus');
select pg_temp.faalt($q$select public.beheer_cursus_opslaan('00000000-0000-0000-0000-0000000ac001', 'OJ cursus', '', 0, 8)$q$, 'prijs_ongeldig', 'een cursus is niet gratis');
select pg_temp.faalt($q$select public.beheer_cursus_opslaan('00000000-0000-0000-0000-0000000ac001', '  ', '', 100, 8)$q$, 'naam_ongeldig', 'een cursus heeft een naam');
select public.beheer_cursus_opslaan('00000000-0000-0000-0000-0000000ac001', 'OJ nieuwe naam', ' Met toelichting ', 19900, 1);
select pg_temp.verwacht(exists (select 1 from public.cursussen where naam = 'OJ nieuwe naam' and prijs_cent = 19900 and toelichting = 'Met toelichting'), 'naam, prijs en toelichting zijn opgeslagen');
select pg_temp.verwacht((select count(*) from public.lesmomenten where cursus_id = '00000000-0000-0000-0000-0000000ac001' and max_deelnemers = 1) = 2, 'de plekken gelden voor alle lessen');
select pg_temp.verwacht(exists (select 1 from public.lessoorten where naam = 'OJ nieuwe naam'), 'de lessen in het rooster krijgen de nieuwe naam');
reset role;
insert into public.klanten (id, voornaam, email) values ('00000000-0000-0000-0000-0000000ba001', 'Hes', 'oj-hes@example.test');
update public.lesmomenten set max_deelnemers = 2 where cursus_id = '00000000-0000-0000-0000-0000000ac001';
insert into t values ('cursus2', (public.boek_cursus('00000000-0000-0000-0000-0000000ac001', 'Hes', 'oj-hes@example.test') ->> 'betaling_id')::uuid);
select privaat.verwerk_betaling((select id from t where naam = 'cursus'), 'betaald');
select privaat.verwerk_betaling((select id from t where naam = 'cursus2'), 'betaald');
set local role authenticated;
select pg_temp.faalt($q$select public.beheer_cursus_opslaan('00000000-0000-0000-0000-0000000ac001', 'OJ nieuwe naam', '', 19900, 1)$q$, 'plekken_te_weinig', 'niet minder plekken dan deelnemers');

-- Mail aan de deelnemers
select pg_temp.verwacht(public.beheer_les_mail_klaarzetten('00000000-0000-0000-0000-0000000ad003', 'Hoi') = '{"aan": ["oj-cor@example.test", "oj-hes@example.test"], "onderwerp": "Je les is verplaatst: OJ nieuwe naam"}'::jsonb,
  'alleen de geboekte deelnemers krijgen mail');
select pg_temp.faalt($q$select public.beheer_les_mail_klaarzetten('00000000-0000-0000-0000-0000000ad003', '  ')$q$, 'mail_tekst', 'geen lege mail');
select pg_temp.verwacht((public.beheer_les_mail_klaarzetten('00000000-0000-0000-0000-0000000ad001', 'Hoi') -> 'aan') = '["oj-ans@example.test", "oj-bep@example.test"]'::jsonb, 'losse les: twee deelnemers');
reset role;
select public.mail_verwerk(null, null, null, (select jsonb_agg(jsonb_build_object('message_id', '<oj' || i || '@x>', 'richting', 'uit', 'van', 'n@example.test', 'aan', 'oj-hes@example.test',
  'onderwerp', 'Test', 'datum', now(), 'tekst', 'x')) from generate_series(1, 7) i));
set local role authenticated;
select pg_temp.faalt($q$select public.beheer_les_mail_klaarzetten('00000000-0000-0000-0000-0000000ad003', 'Hoi')$q$, 'mail_rem', 'de mails van deze keer tellen mee in de verzendrem');

reset role;
-- Hes zegt daarna het account op. De klant en de betaalde lessen blijven, en het beheer toont die als klant zonder account.
delete from auth.users where email = 'oj-hes@example.test';
set local role authenticated;
-- Afzenders en klantkaart
select pg_temp.verwacht(exists (select 1 from jsonb_array_elements(public.beheer_mail_afzenders()) a where a ->> 'email' = 'oj-hes@example.test' and a ->> 'soort' = 'cursist' and a ->> 'naam' = 'Hes'), 'de afzender is herkend als cursist');
select pg_temp.verwacht(jsonb_array_length(public.beheer_klantkaart(' OJ-Hes@example.test ') -> 'lessen') = 2 and not (public.beheer_klantkaart('oj-hes@example.test') ->> 'account')::boolean,
  'de klantkaart toont de komende lessen');
select pg_temp.verwacht(public.beheer_klantkaart('niemand@example.test') ->> 'naam' is null, 'een onbekend adres geeft een lege kaart');
reset role;

-- Accounts (migratie 20261215000200)
insert into public.profielen (id, voornaam, achternaam, telefoon, privacy_versie) values
  ('00000000-0000-0000-0000-0000000aa001', 'Baas', 'Beheer', '0612345678', 'test'),
  ('00000000-0000-0000-0000-0000000aa002', 'Gast', 'Ouder', '0612345679', 'test');
insert into public.kinderen (ouder_id, voornaam) values ('00000000-0000-0000-0000-0000000aa002', 'Pim');
insert into public.klanten (voornaam, email) values ('Nooit', 'oj-nooit@example.test');
set local role authenticated;
create temp table acc on commit drop as select a from jsonb_array_elements(public.beheer_accounts()) a where a ->> 'email' like 'oj-%';
select pg_temp.verwacht((select (a ->> 'account')::boolean and a ->> 'naam' = 'Gast Ouder' and a -> 'kinderen' = '["Pim"]' from acc where a ->> 'email' = 'oj-gast@example.test'), 'een account staat erin met naam en kind');
select pg_temp.verwacht((select not (a ->> 'account')::boolean and (a ->> 'lessen')::int = 2 from acc where a ->> 'email' = 'oj-hes@example.test'), 'een betaalde klant zonder account staat erin');
select pg_temp.verwacht(not exists (select 1 from acc where a ->> 'email' in ('oj-beheer@example.test', 'oj-nooit@example.test')), 'beheerders en niet-betalers staan er niet in');
reset role;
rollback;

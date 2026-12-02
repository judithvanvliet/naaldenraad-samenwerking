-- Mijlpaal A: RLS en de boekfunctie. Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/boeken_a_rls.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
begin;

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

-- Verwacht dat een SQL-opdracht faalt met de gegeven foutcode (detail van P0001) of SQLSTATE.
create or replace function pg_temp.faalt(sql text, code text, wat text) returns void language plpgsql as $$
declare v_detail text; v_state text;
begin
  begin
    execute sql;
  exception when others then
    get stacked diagnostics v_detail = pg_exception_detail, v_state = returned_sqlstate;
    if v_detail = code or v_state = code then raise notice 'OK %', wat; return; end if;
    raise exception 'MISLUKT: % (kreeg % / %)', wat, v_state, v_detail;
  end;
  raise exception 'MISLUKT: % (geen fout)', wat;
end $$;

create or replace function pg_temp.als(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'email', (select email from auth.users where id = p_id), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

-- ---------------------------------------------------------------------------------------------
-- Startsituatie: twee ouders, een beheerder, een Kids-proefworkshop met 6 plekken
-- ---------------------------------------------------------------------------------------------
-- Leeg rooster binnen deze transactie, zodat proefdata in de lokale database de tellingen niet verstoort.
delete from public.boekingen;
delete from public.lesmomenten;
delete from public.kinderen;
delete from public.profielen;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ouder.a@example.com', now(), '{"voornaam":"Anna","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('b0000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'ouder.b@example.com', now(), '{"voornaam":"Bram","achternaam":"Test","telefoon":"0612345679","privacy_versie":"test"}'),
  ('c0000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'beheer@example.com', now(), '{}');
insert into public.beheerders (email) values ('beheer@example.com');

select pg_temp.verwacht((select count(*) from public.profielen where id in
  ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002')) = 2,
  'registratie maakt een profiel met NAW-gegevens');
select pg_temp.verwacht(not exists (select 1 from public.profielen where id = 'c0000000-0000-4000-8000-000000000003'),
  'account zonder ouderprofiel (beheerder) krijgt geen profiel');
select pg_temp.faalt($q$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
  ('d0000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'fout@example.com', '{"voornaam":"Fout","achternaam":"Nummer","telefoon":"abc","privacy_versie":"test"}')$q$, '23514',
  'registratie met ongeldig telefoonnummer wordt geweigerd');

-- Een adres op de beheerderslijst geeft alleen rechten met een bevestigd account (tegenlezing 1 december).
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
  ('c9000000-0000-4000-8000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'onbevestigd-beheer@example.com', '{}');
insert into public.beheerders (email) values ('onbevestigd-beheer@example.com');
select pg_temp.als('c9000000-0000-4000-8000-000000000009');
select pg_temp.verwacht(not privaat.is_beheerder(), 'onbevestigd account met beheerdersadres is geen beheerder');
select pg_temp.faalt($q$select public.beheer_rooster()$q$, 'geen_beheerder', 'onbevestigd beheerdersadres krijgt het rooster niet');
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-000000000001","email":"beheer@example.com","role":"authenticated"}', true);
select pg_temp.verwacht(not privaat.is_beheerder(), 'een e-mailclaim zonder bijpassend account geeft geen beheerrechten');
reset role;

update auth.users set last_sign_in_at = now() where id = 'a0000000-0000-4000-8000-000000000001';
select pg_temp.verwacht((select laatste_inlog from public.profielen where id = 'a0000000-0000-4000-8000-000000000001') is not null,
  'inloggen zet laatste_inlog');

insert into public.lessoorten (id, naam, doelgroep, duur_minuten, max_deelnemers)
  values ('e0000000-0000-4000-8000-000000000001', 'RLS-test Kids', 'kinderen', 90, 6);
insert into public.lesmomenten (id, lessoort_id, begint_op, capaciteit, status)
  values ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001',
          date_trunc('day', now()) + interval '14 days' + interval '14 hours', 6, 'open'),
         ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001',
          date_trunc('day', now()) + interval '21 days' + interval '14 hours', 6, 'dicht');

-- Regels voor lesmomenten in de database
select pg_temp.faalt($q$insert into public.lesmomenten (lessoort_id, begint_op, capaciteit)
  values ('e0000000-0000-4000-8000-000000000001', date_trunc('hour', now()) + interval '30 days 15 minutes', 6)$q$, '23514',
  'start op kwart over wordt geweigerd');
select pg_temp.faalt($q$insert into public.lessoorten (naam, doelgroep, duur_minuten, max_deelnemers)
  values ('Kinderles van een uur', 'kinderen', 60, 6)$q$, '23514', 'kinderles van 60 minuten wordt geweigerd');
select pg_temp.faalt($q$insert into public.lessoorten (naam, doelgroep, duur_minuten, max_deelnemers)
  values ('Volwassenen kort', 'volwassenen', 90, 8)$q$, '23514', 'volwassenenles van 90 minuten wordt geweigerd');

-- ---------------------------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------------------------
set local role anon;
select pg_temp.verwacht(jsonb_array_length(public.aanbod()) = 1, 'anon ziet alleen het open lesmoment');
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 6, 'anon ziet 6 vrije plekken');
select pg_temp.verwacht(public.aanbod()::text not like '%Anna%' and public.aanbod()::text not like '%example.com%',
  'aanbod bevat geen namen of e-mailadressen');
do $$
declare t text;
begin
  foreach t in array array['profielen', 'kinderen', 'boekingen', 'lesmomenten', 'lessoorten', 'producten',
                           'tegoeden', 'cursusinschrijvingen', 'inhaaltegoeden'] loop
    begin
      execute format('select count(*) from public.%I', t);
      raise exception 'MISLUKT: anon leest %', t;
    exception when insufficient_privilege then raise notice 'OK anon leest % niet', t;
    end;
  end loop;
end $$;
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001', null)$q$, '42501',
  'anon kan niet boeken');
select pg_temp.faalt($q$select public.beheer_rooster()$q$, '42501', 'anon kan het rooster niet opvragen');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Ouder A: kinderen toevoegen en twee kinderen boeken
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('a0000000-0000-4000-8000-000000000001');
insert into public.kinderen (id, ouder_id, voornaam) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'Lotte'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Sem');
select pg_temp.faalt($q$insert into public.kinderen (ouder_id, voornaam)
  values ('b0000000-0000-4000-8000-000000000002', 'Indringer')$q$, '42501', 'ouder kan geen kind bij een ander zetten');
select pg_temp.verwacht((select count(*) from public.profielen) = 1, 'ouder ziet alleen het eigen profiel');
update public.profielen set telefoon = '06 9999 9999' where id = 'b0000000-0000-4000-8000-000000000002';
reset role;
select pg_temp.verwacht((select telefoon from public.profielen where id = 'b0000000-0000-4000-8000-000000000002') = '0612345679',
  'ouder wijzigt het profiel van een ander niet');
select pg_temp.als('a0000000-0000-4000-8000-000000000001');
select pg_temp.faalt($q$update public.profielen set laatste_inlog = null$q$, '42501', 'ouder kan laatste_inlog niet zelf zetten');
select pg_temp.faalt($q$insert into public.boekingen (lesmoment_id, ouder_id, kind_id, status, vastgehouden_tot)
  values ('f0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001',
          'a1000000-0000-4000-8000-000000000001', 'bevestigd', now())$q$, '42501', 'ouder kan niet rechtstreeks in boekingen schrijven');

-- Eerst het resultaat vastleggen: "between" zou de functie twee keer aanroepen.
create temp table uitkomst on commit drop as
  select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
    array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) as r;
select pg_temp.verwacht((select (r ->> 'vastgehouden_tot')::timestamptz from uitkomst)
  between now() + interval '14 minutes' and now() + interval '16 minutes', 'twee plekken 15 minuten vastgehouden');
select pg_temp.verwacht((select count(*) from public.boekingen where status = 'vastgehouden') = 2, 'ouder ziet twee vastgehouden boekingen');
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 4, 'vastgehouden plekken tellen als bezet');
select pg_temp.verwacht((public.boek('bevestigen', 'f0000000-0000-4000-8000-000000000001', null) ->> 'bevestigd')::int = 2,
  'ouder bevestigt beide kinderen');
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
  array['a1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'al_geboekt', 'zelfde kind twee keer boeken wordt geweigerd');
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000002',
  array['a1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'les_dicht', 'les die dicht staat is niet te boeken');
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001', null)$q$,
  'kind_nodig', 'kinderles zonder kind wordt geweigerd');
select pg_temp.faalt($q$select public.boek('onzin', 'f0000000-0000-4000-8000-000000000001', null)$q$,
  'actie_onbekend', 'onbekende actie wordt geweigerd');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Ouder B: ziet niets van A, vult de les en loopt tegen de capaciteit aan
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('b0000000-0000-4000-8000-000000000002');
select pg_temp.verwacht((select count(*) from public.boekingen) = 0, 'andere ouder ziet geen boekingen van A');
select pg_temp.verwacht((select count(*) from public.kinderen) = 0, 'andere ouder ziet geen kinderen van A');
select pg_temp.verwacht((select count(*) from public.profielen) = 1, 'andere ouder ziet alleen het eigen profiel');
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
  array['a1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'kind_onbekend', 'andere ouder kan het kind van A niet boeken');
select pg_temp.faalt($q$select public.beheer_rooster()$q$, 'geen_beheerder', 'ouder kan het rooster niet opvragen');
insert into public.kinderen (id, ouder_id, voornaam)
  select ('b1000000-0000-4000-8000-00000000000' || i)::uuid, 'b0000000-0000-4000-8000-000000000002', 'Kind ' || i
  from generate_series(1, 5) i;
select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
  array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002',
        'b1000000-0000-4000-8000-000000000003']::uuid[]);
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
  array['b1000000-0000-4000-8000-000000000004', 'b1000000-0000-4000-8000-000000000005']::uuid[])$q$, 'les_vol',
  'twee kinderen bij één vrije plek: alles of niets, geweigerd');
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 1, 'na weigering is er nog steeds één plek vrij');
select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001', array['b1000000-0000-4000-8000-000000000004']::uuid[]);
select pg_temp.faalt($q$select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001',
  array['b1000000-0000-4000-8000-000000000005']::uuid[])$q$, 'les_vol', 'zevende kind boven capaciteit 6 wordt geweigerd');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Na 15 minuten komt een niet-bevestigde plek weer vrij
-- ---------------------------------------------------------------------------------------------
update public.boekingen set vastgehouden_tot = now() - interval '1 second'
  where kind_id = 'b1000000-0000-4000-8000-000000000004';
set local role anon;
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 1, 'verlopen vastgehouden plek telt niet meer mee');
reset role;
select pg_temp.als('b0000000-0000-4000-8000-000000000002');
select pg_temp.verwacht((public.boek('bevestigen', 'f0000000-0000-4000-8000-000000000001', null) ->> 'bevestigd')::int = 3,
  'bevestigen bevestigt alleen de plekken die nog vastgehouden zijn');
select pg_temp.verwacht((select status from public.boekingen where kind_id = 'b1000000-0000-4000-8000-000000000004') = 'vervallen',
  'verlopen plek staat op vervallen na bevestigen');
select public.boek('vasthouden', 'f0000000-0000-4000-8000-000000000001', array['b1000000-0000-4000-8000-000000000005']::uuid[]);
select pg_temp.verwacht((select count(*) from public.boekingen where status = 'vastgehouden') = 1,
  'vrijgekomen plek is opnieuw te boeken');
select pg_temp.verwacht((public.boek('loslaten', 'f0000000-0000-4000-8000-000000000001', null) ->> 'losgelaten')::int = 1,
  'ouder laat een vastgehouden plek zelf los');
select pg_temp.verwacht((public.boek('afzeggen', 'f0000000-0000-4000-8000-000000000001',
  array['b1000000-0000-4000-8000-000000000001']::uuid[]) ->> 'afgezegd')::int = 1, 'ouder zegt één kind af');
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 2, 'afgezegde plek is weer vrij');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Beheerder: ziet alles en de deelnemerslijst, zet lessen open en dicht
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('c0000000-0000-4000-8000-000000000003');
select pg_temp.verwacht((select count(*) from public.profielen) = 2, 'beheerder ziet alle profielen');
select pg_temp.verwacht((select count(*) from public.kinderen) = 7, 'beheerder ziet alle kinderen');
select pg_temp.verwacht(
  (select count(*) from jsonb_array_elements(
     (select r -> 'deelnemers' from jsonb_array_elements(public.beheer_rooster()) r
      where r ->> 'id' = 'f0000000-0000-4000-8000-000000000001')) d) = 4,
  'deelnemerslijst toont alleen bevestigde deelnemers (4)');
select pg_temp.verwacht(exists (
  select 1 from jsonb_array_elements(public.beheer_rooster()) r, jsonb_array_elements(r -> 'deelnemers') d
  where d ->> 'kind' = 'Lotte' and d ->> 'ouder_telefoon' = '06 1234 5678' and d ->> 'ouder_email' = 'ouder.a@example.com'
    and d ->> 'achternaam' = 'Proef'),
  'deelnemerslijst heeft voornaam kind, telefoon en e-mail van de ouder');
update public.lesmomenten set status = 'open' where id = 'f0000000-0000-4000-8000-000000000002';
select pg_temp.verwacht(jsonb_array_length(public.aanbod()) = 2, 'beheerder zet een les open');
insert into public.lesmomenten (lessoort_id, begint_op, capaciteit)
  values ('e0000000-0000-4000-8000-000000000001', date_trunc('day', now()) + interval '28 days 14 hours 30 minutes', 6);
select pg_temp.verwacht((select count(*) from public.lesmomenten) = 3, 'beheerder voegt een lesmoment toe op een half uur');
reset role;

select pg_temp.als('a0000000-0000-4000-8000-000000000001');
update public.lesmomenten set status = 'dicht';
reset role;
select pg_temp.verwacht((select count(*) from public.lesmomenten where status = 'open') = 2, 'ouder kan lessen niet dicht zetten');

-- Lege tabellen voor mijlpaal B bestaan en hebben RLS aan
select pg_temp.verwacht((select bool_and(relrowsecurity) from pg_class where relnamespace = 'public'::regnamespace
  and relname in ('producten', 'tegoeden', 'cursusinschrijvingen', 'inhaaltegoeden')) is true
  and (select count(*) from pg_class where relnamespace = 'public'::regnamespace
  and relname in ('producten', 'tegoeden', 'cursusinschrijvingen', 'inhaaltegoeden')) = 4,
  'tabellen voor mijlpaal B bestaan met RLS aan');

-- Een kind verwijderen geeft de plek vrij
select pg_temp.als('a0000000-0000-4000-8000-000000000001');
delete from public.kinderen where id = 'a1000000-0000-4000-8000-000000000002';
select pg_temp.verwacht((public.aanbod() -> 0 ->> 'vrij')::int = 3, 'kind verwijderen geeft de plek vrij');
reset role;

rollback;

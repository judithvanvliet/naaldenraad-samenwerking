-- Gratis kinderlessen (proefworkshops 23 december): aanmelden per kind via het ouderaccount, zonder Mollie.
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/gratis_kinderen.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
begin;

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

-- Verwacht een fout met deze code (detail van P0001) of SQLSTATE.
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

create or replace function pg_temp.als(p_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'email', (select email from auth.users where id = p_id), 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end $$;

create or replace function pg_temp.anoniem() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
end $$;

-- Boek als eigenaar met een losse les, zoals de Edge Function dat doet (service-rol).
create function pg_temp.server_boek_losse_les(a uuid, b text, c text) returns jsonb language sql security definer as
  $f$ select public.boek_losse_les(a, b, c) $f$;

-- ---------------------------------------------------------------------------------------------
-- Startsituatie
-- ---------------------------------------------------------------------------------------------
delete from public.kinderen;
delete from public.profielen;
update public.boek_instellingen set proefmodus = false, afzegtermijn_uren = 24;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'gratis.a@example.com', now(), '{"voornaam":"Anna","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('b0000000-0000-4000-8000-0000000000b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'gratis.b@example.com', now(), '{"voornaam":"Bram","achternaam":"Test","telefoon":"0612345679","privacy_versie":"test"}'),
  ('c0000000-0000-4000-8000-0000000000c3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'gratis.c@example.com', null, '{"voornaam":"Cas","achternaam":"Onbevestigd","telefoon":"0612345670","privacy_versie":"test"}'),
  ('d0000000-0000-4000-8000-0000000000d4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'gratis.beheer@example.com', now(), '{}');
insert into public.beheerders (email) values ('gratis.beheer@example.com');

insert into public.kinderen (id, ouder_id, voornaam) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-0000000000a1', 'Lotte'),
  ('a1000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-0000000000a1', 'Sem'),
  ('a1000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-0000000000a1', 'Noor'),
  ('b1000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-0000000000b2', 'Bo'),
  ('b1000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-0000000000b2', 'Mees'),
  ('c1000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-0000000000c3', 'Cato');

-- Twee gratis workshops van een uur, de tweede om kwart over (Nederlandse tijd), en een betaalde kinderles.
insert into public.lessoorten (id, naam, doelgroep, strip_geldig, prijs_cent, duur_minuten, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000000f1', 'Test gratis workshop', 'kinderen', false, 0, 60, 3),
  ('00000000-0000-0000-0000-0000000000f2', 'Test betaalde kids', 'kinderen', false, 1500, 90, 6),
  ('00000000-0000-0000-0000-0000000000f3', 'Test gratis volwassenen', 'volwassenen', false, 0, 60, 6);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1',
   (date_trunc('day', now() at time zone 'Europe/Amsterdam') + interval '7 days 10 hours') at time zone 'Europe/Amsterdam', 3),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000f1',
   (date_trunc('day', now() at time zone 'Europe/Amsterdam') + interval '7 days 11 hours 15 minutes') at time zone 'Europe/Amsterdam', 6),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000f2', now() + interval '7 days', 6),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000f1', now() - interval '1 hour', 6),
  ('00000000-0000-0000-0000-0000000000a5', '00000000-0000-0000-0000-0000000000f3', now() + interval '7 days', 6);

select pg_temp.verwacht(
  (select extract(minute from begint_op at time zone 'Europe/Amsterdam') from public.lesmomenten
   where id = '00000000-0000-0000-0000-0000000000a2') = 15,
  'een lesmoment mag op het kwartier beginnen (11.15 uur)');
select pg_temp.verwacht((select max_kinderen_per_les from public.boek_instellingen) = 2,
  'standaard mag een ouder hooguit twee kinderen per les aanmelden');

-- ---------------------------------------------------------------------------------------------
-- Ouder A meldt twee kinderen aan
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('a0000000-0000-4000-8000-0000000000a1');
select pg_temp.verwacht(
  (public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002']::uuid[]) ->> 'geboekt')::int = 2,
  'ouder meldt twee kinderen aan voor een gratis workshop');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'te_veel_kinderen',
  'een derde kind van dezelfde ouder voor dezelfde les wordt geweigerd');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
           'a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'te_veel_kinderen',
  'drie kinderen in één keer wordt geweigerd');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'kind_dubbel',
  'hetzelfde kind twee keer in één aanmelding wordt geweigerd');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['a1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'al_geboekt',
  'een kind dat al is aangemeld, kan niet nog een keer');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['b1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'kind_onbekend',
  'een ouder kan geen kind van een andere ouder aanmelden');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2', array[]::uuid[])$q$,
  'geen_kind', 'aanmelden zonder kind wordt geweigerd');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a3',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'niet_gratis',
  'een betaalde kinderles kan niet via de gratis route');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a5',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'niet_gratis',
  'een gratis les voor volwassenen kan niet via de route voor kinderen');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a4',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'les_voorbij',
  'een workshop die al begonnen is, kan niet meer');

-- Wat de ouder ziet
select pg_temp.verwacht(jsonb_array_length(public.mijn_kinderaanmeldingen()) = 2,
  'de ouder ziet de twee aanmeldingen van de eigen kinderen');
select pg_temp.verwacht(
  (select string_agg(e ->> 'kind', ',' order by e ->> 'kind') from jsonb_array_elements(public.mijn_kinderaanmeldingen()) e) = 'Lotte,Sem',
  'bij elke aanmelding staat de voornaam van het kind');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Plekken: de workshop van 10.00 uur heeft er drie
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('b0000000-0000-4000-8000-0000000000b2');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['b1000000-0000-4000-8000-000000000001', 'b1000000-0000-4000-8000-000000000002']::uuid[])$q$, 'niet_genoeg_plek',
  'twee kinderen terwijl er nog één plek is: geweigerd, en er wordt niemand half aangemeld');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000a1'
  and status = 'geboekt') = 2, 'na de weigering staan er nog steeds twee kinderen in de workshop');
select pg_temp.als('b0000000-0000-4000-8000-0000000000b2');
select pg_temp.verwacht(
  (public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['b1000000-0000-4000-8000-000000000001']::uuid[]) ->> 'geboekt')::int = 1,
  'een kind van een andere ouder op de laatste plek lukt');
select pg_temp.verwacht(jsonb_array_length(public.mijn_kinderaanmeldingen()) = 1,
  'de tweede ouder ziet alleen de eigen aanmelding');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['b1000000-0000-4000-8000-000000000002']::uuid[])$q$, 'les_vol', 'de workshop is vol');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Toegang
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('c0000000-0000-4000-8000-0000000000c3');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['c1000000-0000-4000-8000-000000000001']::uuid[])$q$, 'account_niet_bevestigd',
  'een account met een onbevestigd e-mailadres kan niet aanmelden');
reset role;
select pg_temp.als('d0000000-0000-4000-8000-0000000000d4');
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, 'geen_ouderaccount',
  'een account zonder ouderprofiel kan niet aanmelden');
reset role;
select pg_temp.anoniem();
select pg_temp.faalt($q$select public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a2',
     array['a1000000-0000-4000-8000-000000000003']::uuid[])$q$, '42501',
  'een bezoeker zonder account kan de functie niet aanroepen');
select pg_temp.faalt($q$select public.mijn_kinderaanmeldingen()$q$, '42501',
  'een bezoeker zonder account kan de aanmeldingen niet opvragen');
reset role;

-- De gratis les loopt nooit via Mollie of een strip.
select pg_temp.faalt($q$select pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000a2', 'Iemand', 'iemand@example.com')$q$,
  'alleen_met_account', 'een gratis les kan niet als losse les met betaling worden geboekt');
select pg_temp.verwacht(not exists (select 1 from public.betalingen p join public.boekingen b on b.id = p.boeking_id
  join public.lesmomenten m on m.id = b.lesmoment_id join public.lessoorten s on s.id = m.lessoort_id where s.prijs_cent = 0),
  'er bestaat geen betaling voor een gratis les');

-- ---------------------------------------------------------------------------------------------
-- Afzeggen en het beheer
-- ---------------------------------------------------------------------------------------------
-- De id's opzoeken als eigenaar: een ouder mag de tabel boekingen zelf niet lezen.
select set_config('test.lotte', (select id::text from public.boekingen where kind_id = 'a1000000-0000-4000-8000-000000000001'), true);
select set_config('test.sem', (select id::text from public.boekingen where kind_id = 'a1000000-0000-4000-8000-000000000002'), true);
select pg_temp.verwacht(current_setting('test.lotte') <> '' and current_setting('test.sem') <> '', 'de aanmeldingen bestaan');
select pg_temp.als('b0000000-0000-4000-8000-0000000000b2');
select pg_temp.faalt(format('select public.zeg_kinderaanmelding_af(%L)', current_setting('test.lotte')), 'boeking_onbekend',
  'een ouder kan de aanmelding van een ander kind niet afzeggen');
select pg_temp.verwacht(
  (select count(*) from public.boekingen) = 0, 'een ouder leest de tabel boekingen niet rechtstreeks');
reset role;
select pg_temp.als('a0000000-0000-4000-8000-0000000000a1');
select public.zeg_kinderaanmelding_af(current_setting('test.sem')::uuid);
reset role;
select pg_temp.verwacht((select status from public.boekingen where kind_id = 'a1000000-0000-4000-8000-000000000002') = 'afgezegd',
  'de ouder zegt de aanmelding van één kind af');
select pg_temp.als('a0000000-0000-4000-8000-0000000000a1');
select pg_temp.verwacht(
  (public.boek_gratis_kinderen('00000000-0000-0000-0000-0000000000a1',
     array['a1000000-0000-4000-8000-000000000003']::uuid[]) ->> 'geboekt')::int = 1,
  'na afzeggen komt de plek vrij en mag een ander kind van dezelfde ouder erin');
reset role;

select pg_temp.als('d0000000-0000-4000-8000-0000000000d4');
select pg_temp.verwacht(
  (select string_agg(d ->> 'voornaam', ',' order by d ->> 'voornaam')
   from jsonb_array_elements(public.beheer_rooster()) r, jsonb_array_elements(r -> 'deelnemers') d
   where r ->> 'id' = '00000000-0000-0000-0000-0000000000a1') = 'Bo,Lotte,Noor',
  'Judith ziet in het rooster de voornamen van de kinderen');
select pg_temp.verwacht(
  (select bool_and(d ->> 'ouder' is not null)
   from jsonb_array_elements(public.beheer_rooster()) r, jsonb_array_elements(r -> 'deelnemers') d
   where r ->> 'id' = '00000000-0000-0000-0000-0000000000a1'),
  'bij elk kind staat de naam van de ouder');
reset role;

-- Een kind dat wordt verwijderd (door de ouder, of bij het opruimen van een account): de aanmelding voor een les
-- die nog komt vervalt, de plek komt vrij en de boeking blijft zonder kind staan.
delete from public.kinderen where id = 'b1000000-0000-4000-8000-000000000001';
select pg_temp.verwacht((select status = 'afgezegd' and kind_id is null from public.boekingen
  where lesmoment_id = '00000000-0000-0000-0000-0000000000a1'
    and klant_id = (select id from public.klanten where email = 'gratis.b@example.com')),
  'een verwijderd kind: aanmelding vervalt, zonder fout');
select pg_temp.verwacht((select vrij from jsonb_to_recordset(public.boek_aanbod() -> 'agenda') as a(id uuid, vrij int)
  where id = '00000000-0000-0000-0000-0000000000a1') = 1, 'de plek van het verwijderde kind komt vrij');
select pg_temp.verwacht((public.boek_aanbod() ->> 'max_kinderen_per_les')::int = 2,
  'het aanbod geeft het maximum aantal kinderen per les mee');
delete from auth.users where id = 'a0000000-0000-4000-8000-0000000000a1';
select pg_temp.verwacht(not exists (select 1 from public.boekingen where kind_id is not null
  and klant_id = (select id from public.klanten where email = 'gratis.a@example.com') and status = 'geboekt'),
  'een opgeruimd ouderaccount laat geen aanmeldingen met kinderen achter');

rollback;

-- Accounts (ouders en kinderen): RLS, registratie en de beheerderscontrole.
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/accounts_rls.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
-- Boeken, betalen en de RLS daarvan staan in boeken_regels.sql.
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
-- Startsituatie: twee ouders en een beheerder
-- ---------------------------------------------------------------------------------------------
-- Leeg binnen deze transactie, zodat proefdata in de lokale database de tellingen niet verstoort.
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

-- ---------------------------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------------------------
set local role anon;
do $$
declare t text;
begin
  foreach t in array array['profielen', 'kinderen'] loop
    begin
      execute format('select count(*) from public.%I', t);
      raise exception 'MISLUKT: anon leest %', t;
    exception when insufficient_privilege then raise notice 'OK anon leest % niet', t;
    end;
  end loop;
end $$;
reset role;

-- ---------------------------------------------------------------------------------------------
-- Ouder A: kinderen toevoegen, eigen profiel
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
select pg_temp.faalt($q$update public.profielen set privacy_versie = 'later'$q$, '42501', 'ouder kan de privacyversie niet zelf wijzigen');
update public.profielen set telefoon = '06 1111 2222';
select pg_temp.verwacht((select telefoon from public.profielen) = '06 1111 2222', 'ouder wijzigt het eigen telefoonnummer');
select pg_temp.faalt($q$select public.beheer_rooster()$q$, 'geen_beheerder', 'ouder kan het rooster niet opvragen');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Ouder B: ziet niets van A; maximaal 8 kinderen
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('b0000000-0000-4000-8000-000000000002');
select pg_temp.verwacht((select count(*) from public.kinderen) = 0, 'andere ouder ziet geen kinderen van A');
select pg_temp.verwacht((select count(*) from public.profielen) = 1, 'andere ouder ziet alleen het eigen profiel');
delete from public.kinderen where id = 'a1000000-0000-4000-8000-000000000001';
update public.kinderen set voornaam = 'Overgenomen' where id = 'a1000000-0000-4000-8000-000000000001';
reset role;
select pg_temp.verwacht((select voornaam from public.kinderen where id = 'a1000000-0000-4000-8000-000000000001') = 'Lotte',
  'andere ouder kan het kind van A niet wijzigen of verwijderen');
select pg_temp.als('b0000000-0000-4000-8000-000000000002');
insert into public.kinderen (ouder_id, voornaam)
  select 'b0000000-0000-4000-8000-000000000002', 'Kind ' || i from generate_series(1, 8) i;
select pg_temp.faalt($q$insert into public.kinderen (ouder_id, voornaam)
  values ('b0000000-0000-4000-8000-000000000002', 'Negen')$q$, '23514', 'negende kind wordt geweigerd');
reset role;

-- ---------------------------------------------------------------------------------------------
-- Beheerder ziet alles
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('c0000000-0000-4000-8000-000000000003');
select pg_temp.verwacht(privaat.is_beheerder(), 'bevestigd account met beheerdersadres is beheerder');
select pg_temp.verwacht((select count(*) from public.profielen) = 2, 'beheerder ziet alle profielen');
select pg_temp.verwacht((select count(*) from public.kinderen) = 10, 'beheerder ziet alle kinderen');
select pg_temp.verwacht(jsonb_typeof(public.beheer_rooster()) = 'array', 'beheerder krijgt het rooster');
reset role;

-- Account verwijderen neemt profiel en kinderen mee
delete from auth.users where id = 'a0000000-0000-4000-8000-000000000001';
select pg_temp.verwacht(not exists (select 1 from public.kinderen where ouder_id = 'a0000000-0000-4000-8000-000000000001')
  and not exists (select 1 from public.profielen where id = 'a0000000-0000-4000-8000-000000000001'),
  'account verwijderen verwijdert profiel en kinderen');

rollback;

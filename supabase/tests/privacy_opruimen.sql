-- Akkoord op de privacyverklaring vastleggen en de opruimtaak (migratie 20261203000100).
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/privacy_opruimen.sql
begin;

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

create or replace function pg_temp.faalt(sql text, code text, wat text) returns void language plpgsql as $$
declare v_state text;
begin
  begin
    execute sql;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    if v_state = code then raise notice 'OK %', wat; return; end if;
    raise exception 'MISLUKT: % (kreeg %)', wat, v_state;
  end;
  raise exception 'MISLUKT: % (geen fout)', wat;
end $$;

-- Account aanmaken alsof het p_sinds geleden geregistreerd is. Met p_ouder krijgt het een ouderprofiel.
create or replace function pg_temp.account(p_id uuid, p_email text, p_bevestigd boolean, p_ouder boolean, p_sinds interval)
returns void language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data, created_at)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          case when p_bevestigd then now() - p_sinds end,
          case when p_ouder then '{"voornaam":"Test","achternaam":"Ouder","telefoon":"0612345678","privacy_versie":"test"}'::jsonb
               else '{}'::jsonb end,
          now() - p_sinds);
  update public.profielen set aangemaakt_op = now() - p_sinds, privacy_gelezen_op = now() - p_sinds where id = p_id;
end $$;

create or replace function pg_temp.bestaat(p_id uuid) returns boolean language sql as $$
  select exists (select 1 from auth.users where id = p_id);
$$;

-- Leeg beginnen binnen deze transactie, zodat bestaande proefaccounts de tellingen niet verstoren.
delete from auth.users;

-- ---------------------------------------------------------------------------------------------
-- 1. Akkoord op de privacyverklaring vastleggen
-- ---------------------------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a1000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'akkoord@example.com', now(), '{"voornaam":"Ada","achternaam":"Akkoord","telefoon":"0612345678","privacy_versie":"14 november 2026"}');
select pg_temp.verwacht((select privacy_versie = '14 november 2026' and privacy_gelezen_op is not null
  from public.profielen where id = 'a1000000-0000-4000-8000-000000000001'),
  'registratie legt versie en moment van het privacyakkoord vast');

select pg_temp.faalt($q$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
  ('a2000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'zonder@example.com', '{"voornaam":"Zeno","achternaam":"Zonder","telefoon":"0612345678"}')$q$, '23514',
  'registratie zonder privacyversie wordt geweigerd');
select pg_temp.faalt($q$insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data) values
  ('a3000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'leeg@example.com', '{"voornaam":"Lea","achternaam":"Leeg","telefoon":"0612345678","privacy_versie":"  "}')$q$, '23514',
  'registratie met lege privacyversie wordt geweigerd');

-- Een ouder kan de vastgelegde versie niet zelf aanpassen.
select set_config('request.jwt.claims', '{"sub":"a1000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select pg_temp.faalt($q$update public.profielen set privacy_versie = 'later' where id = 'a1000000-0000-4000-8000-000000000001'$q$,
  '42501', 'ouder kan de vastgelegde privacyversie niet wijzigen');
select pg_temp.faalt($q$select privaat.opruimen()$q$, '42501', 'ingelogde gebruiker kan de opruimtaak niet starten');
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select pg_temp.faalt($q$select privaat.opruimen()$q$, '42501', 'anon kan de opruimtaak niet starten');
reset role;
delete from auth.users;

-- ---------------------------------------------------------------------------------------------
-- 2. Opruimen
-- ---------------------------------------------------------------------------------------------
insert into public.beheerders (email) values ('oud-beheer@example.com'), ('onbevestigd-beheer@example.com')
  on conflict do nothing;

-- Onbevestigd
select pg_temp.account('b1000000-0000-4000-8000-000000000001', 'onbevestigd-oud@example.com', false, true, interval '8 days');
select pg_temp.account('b2000000-0000-4000-8000-000000000002', 'onbevestigd-nieuw@example.com', false, true, interval '3 days');
select pg_temp.account('b3000000-0000-4000-8000-000000000003', 'onbevestigd-beheer@example.com', false, false, interval '30 days');
-- Inactief
select pg_temp.account('c1000000-0000-4000-8000-000000000001', 'inactief@example.com', true, true, interval '3 years');
update auth.users set last_sign_in_at = now() - interval '25 months' where id = 'c1000000-0000-4000-8000-000000000001';
insert into public.kinderen (ouder_id, voornaam) values ('c1000000-0000-4000-8000-000000000001', 'Kim');
select pg_temp.account('c2000000-0000-4000-8000-000000000002', 'oud-maar-ingelogd@example.com', true, true, interval '3 years');
update auth.users set last_sign_in_at = now() - interval '11 months' where id = 'c2000000-0000-4000-8000-000000000002';
select pg_temp.account('c3000000-0000-4000-8000-000000000003', 'oud-met-les@example.com', true, true, interval '3 years');
select pg_temp.account('c4000000-0000-4000-8000-000000000004', 'oud-beheer@example.com', true, true, interval '3 years');
select pg_temp.account('c5000000-0000-4000-8000-000000000005', 'dashboard@example.com', true, false, interval '3 years');
select pg_temp.account('c6000000-0000-4000-8000-000000000006', 'nooit-ingelogd@example.com', true, true, interval '25 months');
select pg_temp.account('c7000000-0000-4000-8000-000000000007', 'oud-met-kaart@example.com', true, true, interval '3 years');

-- c3 had een jaar geleden nog een les en c7 heeft een strippenkaart die nog geldig is. Lessen en kaarten staan bij
-- de klant (boeken) met hetzelfde e-mailadres als het account.
insert into public.klanten (id, voornaam, email) values
  ('e3000000-0000-4000-8000-000000000003', 'Oud', 'oud-met-les@example.com'),
  ('e7000000-0000-4000-8000-000000000007', 'Kaart', 'oud-met-kaart@example.com');
insert into public.lessoorten (id, naam, doelgroep, prijs_cent, duur_minuten, max_deelnemers)
  values ('d0000000-0000-4000-8000-000000000001', 'Opruimtest volwassenen', 'volwassenen', 3500, 120, 6);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers)
  values ('d1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001',
          date_trunc('hour', now() - interval '1 year'), 6);
insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status, aangemaakt_op)
  values ('d1000000-0000-4000-8000-000000000001', 'e3000000-0000-4000-8000-000000000003', 'los', 'geboekt',
          now() - interval '13 months');
insert into public.kaartsoorten (id, naam, doelgroep, strippen, prijs_cent, geldig_maanden)
  values ('d2000000-0000-4000-8000-000000000001', 'Opruimtest kaart', 'volwassenen', 5, 15500, 36);
insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal, status, gekocht_op, geldig_tot, aangemaakt_op)
  values ('e7000000-0000-4000-8000-000000000007', 'd2000000-0000-4000-8000-000000000001', 5, 'actief',
          now() - interval '30 months', now() + interval '6 months', now() - interval '30 months');

select pg_temp.verwacht(privaat.opruimen() = '{"onbevestigd": 1, "inactief": 2}'::jsonb,
  'opruimen meldt 1 onbevestigd en 2 inactieve accounts');

select pg_temp.verwacht(not pg_temp.bestaat('b1000000-0000-4000-8000-000000000001'), 'onbevestigd na 8 dagen: verwijderd');
select pg_temp.verwacht(not exists (select 1 from public.profielen where id = 'b1000000-0000-4000-8000-000000000001'),
  'met het onbevestigde account is ook het profiel weg');
select pg_temp.verwacht(pg_temp.bestaat('b2000000-0000-4000-8000-000000000002'), 'onbevestigd na 3 dagen: blijft');
select pg_temp.verwacht(pg_temp.bestaat('b3000000-0000-4000-8000-000000000003'), 'onbevestigd beheerdersadres: blijft');
select pg_temp.verwacht(not pg_temp.bestaat('c1000000-0000-4000-8000-000000000001'), 'ruim 2 jaar niet ingelogd en geen les: verwijderd');
select pg_temp.verwacht(not exists (select 1 from public.kinderen where ouder_id = 'c1000000-0000-4000-8000-000000000001'),
  'kinderen van een verwijderd account zijn ook weg');
select pg_temp.verwacht(not pg_temp.bestaat('c6000000-0000-4000-8000-000000000006'), 'bevestigd maar nooit ingelogd, 25 maanden oud: verwijderd');
select pg_temp.verwacht(pg_temp.bestaat('c2000000-0000-4000-8000-000000000002'), 'oud account dat binnen 2 jaar inlogde: blijft');
select pg_temp.verwacht(pg_temp.bestaat('c3000000-0000-4000-8000-000000000003'), 'oud account met een les binnen 2 jaar: blijft');
select pg_temp.verwacht(exists (select 1 from public.boekingen where klant_id = 'e3000000-0000-4000-8000-000000000003'),
  'boeking van een blijvend account is intact');
select pg_temp.verwacht(pg_temp.bestaat('c7000000-0000-4000-8000-000000000007'), 'oud account met een geldige strippenkaart: blijft');
select pg_temp.verwacht(pg_temp.bestaat('c4000000-0000-4000-8000-000000000004'), 'beheerder met oud ouderprofiel: blijft');
select pg_temp.verwacht(pg_temp.bestaat('c5000000-0000-4000-8000-000000000005'), 'account zonder ouderprofiel (dashboard): blijft');

select pg_temp.verwacht(privaat.opruimen() = '{"onbevestigd": 0, "inactief": 0}'::jsonb, 'tweede keer opruimen verwijdert niets');
select pg_temp.verwacht((select count(*) from privaat.opruimlog where gedraaid_op = now()) = 2,
  'elke run staat in het opruimlog, alleen met aantallen');
select pg_temp.verwacht(exists (select 1 from cron.job where jobname = 'naaldenraad-opruimen'
  and schedule = '17 3 * * *' and active), 'opruimtaak staat dagelijks ingepland');

rollback;

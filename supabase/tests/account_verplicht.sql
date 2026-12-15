-- Boeken alleen met een account (migratie 20261216000100). Alleen lokaal; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/account_verplicht.sql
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

update public.boek_instellingen set proefmodus = false;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-00000000ac01', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'av.met@example.test', now(), '{"voornaam":"Mia","achternaam":"Proef","telefoon":"0612345678","privacy_versie":"test"}'),
  ('a0000000-0000-4000-8000-00000000ac02', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'av.onbevestigd@example.test', null, '{"voornaam":"Oki","achternaam":"Proef","telefoon":"0612345678","privacy_versie":"test"}'),
  ('a0000000-0000-4000-8000-00000000ac03', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'av.beheer@example.test', now(), '{}');
insert into public.lessoorten (id, naam, doelgroep, strip_geldig, prijs_cent, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000ab901', 'AV les', 'volwassenen', true, 3500, 8),
  ('00000000-0000-0000-0000-0000000ab902', 'AV cursus', 'volwassenen', false, 3500, 8);
insert into public.cursussen (id, naam, prijs_cent) values ('00000000-0000-0000-0000-0000000ac901', 'AV cursus', 18500);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers, cursus_id) values
  ('00000000-0000-0000-0000-0000000ad901', '00000000-0000-0000-0000-0000000ab901', now() + interval '7 days', 8, null),
  ('00000000-0000-0000-0000-0000000ad902', '00000000-0000-0000-0000-0000000ab902', now() + interval '8 days', 8, '00000000-0000-0000-0000-0000000ac901');
insert into public.kaartsoorten (id, naam, doelgroep, strippen, prijs_cent) values
  ('00000000-0000-0000-0000-0000000ae901', 'AV kaart', 'volwassenen', 5, 15500);

-- Zonder account, met een onbevestigd account en als beheerder zonder profiel: alle drie de soorten geweigerd.
do $$
declare adres text; q text;
begin
  foreach adres in array array['av.zonder@example.test', 'av.onbevestigd@example.test', 'av.beheer@example.test'] loop
    foreach q in array array[
      format('select public.boek_losse_les(%L, %L, %L)', '00000000-0000-0000-0000-0000000ad901', 'X', adres),
      format('select public.koop_strippenkaart(%L, %L, %L)', '00000000-0000-0000-0000-0000000ae901', 'X', adres),
      format('select public.boek_cursus(%L, %L, %L)', '00000000-0000-0000-0000-0000000ac901', 'X', adres)] loop
      perform pg_temp.faalt(q, 'account_nodig', split_part(split_part(q, 'public.', 2), '(', 1) || ' geweigerd voor ' || adres);
    end loop;
  end loop;
end $$;
select pg_temp.verwacht(not exists (select 1 from public.klanten where email like 'av.%'), 'een geweigerde boeking laat geen klant achter');

-- Met een bevestigd account kan het wel, ook met hoofdletters in het adres.
select pg_temp.verwacht((public.boek_losse_les('00000000-0000-0000-0000-0000000ad901', 'Mia', 'AV.Met@example.test') ->> 'betaling_id') is not null, 'losse les met account');
select pg_temp.verwacht((public.koop_strippenkaart('00000000-0000-0000-0000-0000000ae901', 'Mia', 'av.met@example.test') ->> 'betaling_id') is not null, 'strippenkaart met account');
select pg_temp.verwacht((public.boek_cursus('00000000-0000-0000-0000-0000000ac901', 'Mia', 'av.met@example.test') ->> 'betaling_id') is not null, 'cursus met account');
select pg_temp.verwacht((select count(*) from public.klanten where email = 'av.met@example.test') = 1, 'één klant');

rollback;

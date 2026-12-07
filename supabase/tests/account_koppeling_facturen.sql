-- Account gekoppeld aan de klant, en facturen bij betalingen (migratie 20261206000100).
-- Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/account_koppeling_facturen.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
begin;

-- De test begint bij lege bedrijfsgegevens, ook als ze lokaal al zijn ingevuld (snippet 2026-12-08). De rollback zet ze terug.
update public.bedrijfsgegevens set straat_huisnummer = null, postcode = null, plaats = null, kvk = null, btw_id = null,
  btw_regeling = 'onbekend', btw_percentage = 21.0;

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

-- Zoals de Edge Functions (service-rol): boeken en de uitkomst van de betaling verwerken.
create function pg_temp.server_les(a uuid, b text, c text) returns uuid language sql security definer as
  $f$ select (public.boek_losse_les(a, b, c) ->> 'betaling_id')::uuid $f$;
create function pg_temp.server_kaart(a uuid, b text, c text) returns uuid language sql security definer as
  $f$ select (public.koop_strippenkaart(a, b, c) ->> 'betaling_id')::uuid $f$;
create function pg_temp.betaal(p uuid, u text) returns text language sql security definer as
  $f$ select privaat.verwerk_betaling(p, u) $f$;
create temp table t (naam text primary key, id uuid);
grant all on t to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Startsituatie
-- ---------------------------------------------------------------------------------------------
update public.boek_instellingen set proefmodus = false;
alter table public.facturen disable trigger factuur_vast;
delete from public.facturen;
alter table public.facturen enable trigger factuur_vast;
delete from privaat.factuurteller;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-00000000f0a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'factuur.a@example.com', now(), '{"voornaam":"Anna","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('b0000000-0000-4000-8000-00000000f0b2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'factuur.b@example.com', now(), '{"voornaam":"Bram","achternaam":"Test","telefoon":"0612345679","privacy_versie":"test"}'),
  ('c0000000-0000-4000-8000-00000000f0c3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'factuur.c@example.com', null, '{"voornaam":"Cas","achternaam":"Onbevestigd","telefoon":"0612345670","privacy_versie":"test"}'),
  ('d0000000-0000-4000-8000-00000000f0d4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'factuur.beheer@example.com', now(), '{}');
insert into public.beheerders (email) values ('factuur.beheer@example.com');

insert into public.lessoorten (naam, prijs_cent, max_deelnemers) values ('Testles factuur', 3500, 4);
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
  select id, now() + interval '10 days', 4 from public.lessoorten where naam = 'Testles factuur';
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
  select id, now() + interval '11 days', 4 from public.lessoorten where naam = 'Testles factuur';
insert into public.kaartsoorten (naam, strippen, prijs_cent) values ('Testkaart factuur', 5, 15500);
insert into t select 'les1', (select m.id from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
                              where s.naam = 'Testles factuur' order by m.begint_op limit 1);
insert into t select 'les2', (select m.id from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
                              where s.naam = 'Testles factuur' order by m.begint_op desc limit 1);
insert into t select 'kaart', id from public.kaartsoorten where naam = 'Testkaart factuur';

-- ---------------------------------------------------------------------------------------------
-- 1. Account zonder boekingen: geen klant, en het overzicht maakt er ook geen aan
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('a0000000-0000-4000-8000-00000000f0a1');
select pg_temp.verwacht((public.mijn_account_overzicht() ->> 'klant')::boolean = false, 'account zonder boeking heeft nog geen klant');
select pg_temp.verwacht(public.mijn_facturen() = '[]'::jsonb, 'account zonder boeking heeft geen facturen');
reset role;
select pg_temp.verwacht(not exists (select 1 from public.klanten where email = 'factuur.a@example.com'), 'het overzicht maakt geen klant aan');

-- ---------------------------------------------------------------------------------------------
-- 2. Betaalde les op hetzelfde adres komt in het account, met factuur
-- ---------------------------------------------------------------------------------------------
insert into t select 'p1', pg_temp.server_les((select id from t where naam = 'les1'), 'Anna', 'Factuur.A@example.com');
select pg_temp.verwacht(not exists (select 1 from public.facturen), 'openstaande betaling heeft nog geen factuur');
select pg_temp.verwacht(pg_temp.betaal((select id from t where naam = 'p1'), 'betaald') = 'betaald', 'betaling slaagt');
select pg_temp.verwacht((select count(*) from public.facturen) = 1, 'betaalde betaling krijgt één factuur');
select pg_temp.verwacht(pg_temp.betaal((select id from t where naam = 'p1'), 'betaald') = 'betaald', 'dezelfde melding nog een keer verandert niets');
select pg_temp.verwacht((select count(*) from public.facturen) = 1, 'geen tweede factuur bij een dubbele melding');
select pg_temp.verwacht((select nummer from public.facturen) = to_char(now() at time zone 'Europe/Amsterdam', 'YYYY') || '-0001',
  'eerste factuur van het jaar heeft nummer 0001');
select pg_temp.verwacht((select omschrijving like 'Testles factuur, les op __-__-____' and bedrag_cent = 3500 and naam = 'Anna'
  and btw_regeling = 'onbekend' and btw_cent is null from public.facturen), 'factuur heeft omschrijving, bedrag en naam; btw nog onbekend');

-- Alleen hetzelfde bevestigde adres is niet genoeg: zonder de code uit de mail ziet het account nog niets.
select pg_temp.als('a0000000-0000-4000-8000-00000000f0a1');
select pg_temp.verwacht((public.mijn_account_overzicht() ->> 'klant')::boolean = false
  and (public.mijn_account_overzicht() ->> 'te_koppelen')::boolean, 'zelfde adres maar nog niet gekoppeld: geen lessen, wel de hint');
select pg_temp.verwacht(public.mijn_facturen() = '[]'::jsonb, 'niet gekoppeld: geen facturen');
select pg_temp.faalt($$select public.koppel_account(gen_random_uuid())$$, 'niet_te_koppelen', 'koppelen met een verzonnen code lukt niet');
reset role;
insert into t select 'codeA', toegangscode from public.klanten where email = 'factuur.a@example.com';
-- Een ander account met de code van Anna: het adres klopt niet, dus geen koppeling.
select pg_temp.als('b0000000-0000-4000-8000-00000000f0b2');
select pg_temp.faalt(format('select public.koppel_account(%L)', (select id from t where naam = 'codeA')), 'niet_te_koppelen',
  'de code van een ander koppelt niet aan een account met een ander adres');
reset role;
select pg_temp.als('c0000000-0000-4000-8000-00000000f0c3');
select pg_temp.faalt(format('select public.koppel_account(%L)', (select id from t where naam = 'codeA')), 'account_niet_bevestigd',
  'een onbevestigd account koppelt niet');
reset role;
select pg_temp.als('a0000000-0000-4000-8000-00000000f0a1');
select pg_temp.verwacht((public.koppel_account((select id from t where naam = 'codeA')) ->> 'gekoppeld')::boolean, 'Anna koppelt met haar eigen code');
select pg_temp.verwacht((public.mijn_account_overzicht() ->> 'klant')::boolean, 'account ziet nu de klant');
select pg_temp.verwacht(jsonb_array_length(public.mijn_account_overzicht() -> 'boekingen') = 1, 'de betaalde les staat in het account');
select pg_temp.verwacht((public.mijn_account_overzicht() ->> 'toegangscode') is not null, 'het account krijgt de toegangscode voor afzeggen en verzetten');
select pg_temp.verwacht(jsonb_array_length(public.mijn_facturen()) = 1 and public.mijn_facturen() -> 0 ->> 'betaling_status' = 'betaald',
  'de factuur staat in het account');
reset role;

-- ---------------------------------------------------------------------------------------------
-- 3. Btw-regeling en doorlopende nummers
-- ---------------------------------------------------------------------------------------------
update public.bedrijfsgegevens set btw_regeling = 'btw', btw_percentage = 21.0, kvk = '12345678', btw_id = 'NL123456789B01',
  straat_huisnummer = 'Teststraat 1', postcode = '2201 AA', plaats = 'Noordwijk';
insert into t select 'p2', pg_temp.server_kaart((select id from t where naam = 'kaart'), 'Anna', 'factuur.a@example.com');
select pg_temp.betaal((select id from t where naam = 'p2'), 'betaald');
select pg_temp.verwacht((select nummer like '%-0002' and btw_cent = 2690 and btw_percentage = 21.0 and verkoper ->> 'kvk' = '12345678'
  from public.facturen where betaling_id = (select id from t where naam = 'p2')), 'tweede factuur: nummer 0002, btw uit 155 euro is 26,90, verkoper vastgelegd');
select pg_temp.verwacht((select verkoper ->> 'kvk' is null from public.facturen where betaling_id = (select id from t where naam = 'p1')),
  'eerdere factuur verandert niet als de bedrijfsgegevens wijzigen');

update public.bedrijfsgegevens set btw_regeling = 'kor';
insert into t select 'p3', pg_temp.server_les((select id from t where naam = 'les1'), 'Bram', 'factuur.b@example.com');
select pg_temp.betaal((select id from t where naam = 'p3'), 'betaald');
select pg_temp.verwacht((select nummer like '%-0003' and btw_cent = 0 and btw_percentage is null
  from public.facturen where betaling_id = (select id from t where naam = 'p3')), 'kleineondernemersregeling: geen btw op de factuur');

-- Mislukte en te late betalingen krijgen geen factuur en geen nummer.
insert into t select 'p4', pg_temp.server_les((select id from t where naam = 'les2'), 'Bram', 'factuur.b@example.com');
select pg_temp.betaal((select id from t where naam = 'p4'), 'mislukt');
insert into t select 'p5', pg_temp.server_les((select id from t where naam = 'les2'), 'Bram', 'factuur.b@example.com');
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select id from t where naam = 'p5');
select pg_temp.verwacht(pg_temp.betaal((select id from t where naam = 'p5'), 'betaald') = 'betaald_na_verlopen', 'te late betaling wordt betaald_na_verlopen');
select pg_temp.verwacht((select count(*) from public.facturen) = 3 and (select laatste from privaat.factuurteller) = 3,
  'mislukt en te laat: geen factuur en geen gat in de nummering');

-- ---------------------------------------------------------------------------------------------
-- 4. Afscherming
-- ---------------------------------------------------------------------------------------------
insert into t select 'codeB', toegangscode from public.klanten where email = 'factuur.b@example.com';
select pg_temp.als('b0000000-0000-4000-8000-00000000f0b2');
select public.koppel_account((select id from t where naam = 'codeB'));
select pg_temp.verwacht(jsonb_array_length(public.mijn_facturen()) = 1 and public.mijn_facturen() -> 0 ->> 'naam' = 'Bram',
  'Bram ziet alleen zijn eigen factuur');
select pg_temp.verwacht((select count(*) from public.facturen) = 0, 'een klant leest de tabel facturen niet rechtstreeks');
select pg_temp.verwacht((select count(*) from public.bedrijfsgegevens) = 0, 'een klant leest de bedrijfsgegevens niet rechtstreeks');
do $$ declare n integer; begin
  update public.bedrijfsgegevens set kvk = '87654321'; get diagnostics n = row_count;
  perform pg_temp.verwacht(n = 0, 'een klant wijzigt de bedrijfsgegevens niet');
end $$;
select pg_temp.faalt($$insert into public.facturen (nummer, jaar, volgnummer, betaling_id, klant_id, datum, naam, omschrijving, bedrag_cent, btw_regeling, verkoper)
  select '2026-9999', 2026, 9999, betaling_id, klant_id, datum, naam, omschrijving, bedrag_cent, btw_regeling, verkoper from public.facturen$$,
  '42501', 'een klant schrijft geen facturen');
reset role;

select pg_temp.als('c0000000-0000-4000-8000-00000000f0c3');
select pg_temp.faalt('select public.mijn_account_overzicht()', 'account_niet_bevestigd', 'onbevestigd account ziet geen lessen');
select pg_temp.faalt('select public.mijn_facturen()', 'account_niet_bevestigd', 'onbevestigd account ziet geen facturen');
reset role;

select pg_temp.anoniem();
select pg_temp.faalt('select public.mijn_facturen()', '42501', 'een bezoeker zonder account roept mijn_facturen niet aan');
select pg_temp.faalt('select public.mijn_account_overzicht()', '42501', 'een bezoeker zonder account roept mijn_account_overzicht niet aan');
select pg_temp.faalt('select count(*) from public.facturen', '42501', 'een bezoeker leest de tabel facturen niet');
reset role;

select pg_temp.als('d0000000-0000-4000-8000-00000000f0d4');
select pg_temp.verwacht((select count(*) from public.facturen) = 3, 'de beheerder leest alle facturen');
do $$ declare n integer; begin
  update public.bedrijfsgegevens set kvk = '87654321'; get diagnostics n = row_count;
  perform pg_temp.verwacht(n = 1, 'de beheerder wijzigt de bedrijfsgegevens');
end $$;
select pg_temp.faalt($$delete from public.facturen$$, '42501', 'ook de beheerder verwijdert geen facturen');
reset role;
select pg_temp.faalt($$update public.facturen set bedrag_cent = 1$$, '42501', 'een factuur is niet te wijzigen, ook niet door de eigenaar van de database');
select pg_temp.faalt($$delete from public.facturen$$, '42501', 'een factuur is niet te verwijderen, ook niet door de eigenaar van de database');

-- Wijzigt het adres van het account, dan vervalt de toegang.
update auth.users set email = 'factuur.b.nieuw@example.com' where id = 'b0000000-0000-4000-8000-00000000f0b2';
select pg_temp.als('b0000000-0000-4000-8000-00000000f0b2');
select pg_temp.verwacht(public.mijn_facturen() = '[]'::jsonb and (public.mijn_account_overzicht() ->> 'klant')::boolean = false,
  'na een adreswijziging ziet het account de oude klant niet meer');
reset role;
update auth.users set email = 'factuur.b@example.com' where id = 'b0000000-0000-4000-8000-00000000f0b2';

-- Een fout bij het factureren draait de betaling niet terug.
alter table public.bedrijfsgegevens disable trigger all;
create temp table bg as select * from public.bedrijfsgegevens;
delete from public.bedrijfsgegevens;
insert into t select 'p6', pg_temp.server_kaart((select id from t where naam = 'kaart'), 'Bram', 'factuur.b@example.com');
select pg_temp.verwacht(pg_temp.betaal((select id from t where naam = 'p6'), 'betaald') = 'betaald', 'zonder bedrijfsgegevens slaagt de betaling toch');
select pg_temp.verwacht(not exists (select 1 from public.facturen where betaling_id = (select id from t where naam = 'p6'))
  and exists (select 1 from privaat.factuurfouten where betaling_id = (select id from t where naam = 'p6'))
  and (select laatste from privaat.factuurteller) = 3, 'de fout is gelogd, er is geen factuur en geen nummer verbruikt');
insert into public.bedrijfsgegevens select * from bg;
select privaat.factuur_alsnog((select id from t where naam = 'p6'));
select pg_temp.verwacht((select nummer like '%-0004' from public.facturen where betaling_id = (select id from t where naam = 'p6'))
  and not exists (select 1 from privaat.factuurfouten), 'alsnog gefactureerd met het volgende nummer, foutregel weg');
select pg_temp.als('a0000000-0000-4000-8000-00000000f0a1');
select pg_temp.faalt('select privaat.klant_bij_account()', '42501', 'hulpfuncties in privaat zijn niet aan te roepen door een account');
select pg_temp.faalt('select count(*) from privaat.account_koppelingen', '42501', 'de koppeltabel is niet te lezen door een account');
reset role;

-- Terugboeking: de factuur blijft, de status staat erbij.
update public.betalingen set status = 'teruggeboekt' where id = (select id from t where naam = 'p3');
select pg_temp.als('b0000000-0000-4000-8000-00000000f0b2');
select pg_temp.verwacht(exists (select 1 from jsonb_array_elements(public.mijn_facturen()) f where f ->> 'betaling_status' = 'teruggeboekt'),
  'na een terugboeking staat de status bij de factuur');
reset role;

rollback;

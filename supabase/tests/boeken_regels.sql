-- Spelregels van boeken en betalen. Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/boeken_regels.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
-- now() staat binnen een transactie stil. De tests verschuiven daarom de lestijd of de geldigheid, niet de klok.
begin;

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

-- Roept een stuk SQL aan en verwacht een spelregelfout met deze code (detail van de fout).
create or replace function pg_temp.verwacht_fout(q text, code text, wat text) returns void language plpgsql as $$
declare d text;
begin
  begin
    execute q;
  exception when sqlstate 'P0001' then
    get stacked diagnostics d = pg_exception_detail;
    if d = code then raise notice 'OK %', wat; return; end if;
    raise exception 'MISLUKT: % (kreeg %, verwachtte %)', wat, d, code;
  end;
  raise exception 'MISLUKT: % (geen fout)', wat;
end $$;

-- Betalen en boeken met betaling lopen via de Edge Functions (service-rol). De tests roepen ze aan via deze
-- hulpfuncties, die als eigenaar draaien. De rechten zelf worden onderaan apart getest.
create function pg_temp.betaal(p uuid, u text) returns jsonb language sql security definer as
  $f$ select jsonb_build_object('status', privaat.verwerk_betaling(p, u)) $f$;
create function pg_temp.server_boek_losse_les(a uuid, b text, c text) returns jsonb language sql security definer as
  $f$ select public.boek_losse_les(a, b, c) $f$;
create function pg_temp.server_koop_strippenkaart(a uuid, b text, c text) returns jsonb language sql security definer as
  $f$ select public.koop_strippenkaart(a, b, c) $f$;
create function pg_temp.server_boek_cursus(a uuid, b text, c text) returns jsonb language sql security definer as
  $f$ select public.boek_cursus(a, b, c) $f$;

-- Boeken kan alleen met een account (migratie 20261216000100): geef iedereen die hier boekt er een.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data)
  select gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', adres, now(),
         '{"voornaam":"Test","achternaam":"Proef","telefoon":"0612345678","privacy_versie":"test"}'
  from unnest(array['anna@example.test', 'bas@example.test', 'cor@example.test', 'dia@example.test', 'eva@example.test', 'fem@example.test', 'hans@example.test', 'ina@example.test', 'jan@example.test', 'kas@example.test', 'kim@example.test', 'lot@example.test', 'mo@example.test', 'nel@example.test', 'oda@example.test', 'pim@example.test', 'ria@example.test', 'x@example.test']) adres;

-- Eigen testaanbod, los van de proefgegevens.
update public.boek_instellingen set proefmodus = true, betaaltermijn_minuten = 15, afzegtermijn_uren = 24;
insert into public.lessoorten (id, naam, doelgroep, strip_geldig, prijs_cent, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000000a1', 'Test eigen project', 'volwassenen', true, 2500, 2),
  ('00000000-0000-0000-0000-0000000000a2', 'Test kids', 'kinderen', false, 1500, 2),
  ('00000000-0000-0000-0000-0000000000a3', 'Test basis', 'volwassenen', false, 2500, 2),
  ('00000000-0000-0000-0000-0000000000a4', 'Test kids met kaart', 'kinderen', true, 1500, 2);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', now() + interval '7 days', 2),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', now() + interval '7 days', 2),
  ('00000000-0000-0000-0000-0000000000b3', '00000000-0000-0000-0000-0000000000a1', now() + interval '24 hours 1 minute', 2),
  ('00000000-0000-0000-0000-0000000000b4', '00000000-0000-0000-0000-0000000000a1', now() + interval '23 hours 59 minutes', 2),
  ('00000000-0000-0000-0000-0000000000b5', '00000000-0000-0000-0000-0000000000a1', now() + interval '24 hours', 2),
  ('00000000-0000-0000-0000-0000000000b6', '00000000-0000-0000-0000-0000000000a1', now() + interval '14 days', 1),
  ('00000000-0000-0000-0000-0000000000b7', '00000000-0000-0000-0000-0000000000a3', now() + interval '7 days', 2),
  ('00000000-0000-0000-0000-0000000000b8', '00000000-0000-0000-0000-0000000000a1', now() + interval '21 days', 2),
  ('00000000-0000-0000-0000-0000000000b9', '00000000-0000-0000-0000-0000000000a1', now() - interval '1 hour', 2),
  ('00000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000a4', now() + interval '7 days', 2),
  ('00000000-0000-0000-0000-0000000000bc', '00000000-0000-0000-0000-0000000000a1', now() + interval '10 days', 2);
insert into public.kaartsoorten (id, naam, strippen, prijs_cent) values
  ('00000000-0000-0000-0000-0000000000c5', 'Test kaart 5', 5, 10000);
insert into public.kaartsoorten (id, naam, doelgroep, strippen, prijs_cent) values
  ('00000000-0000-0000-0000-0000000000c6', 'Test kidskaart 5', 'kinderen', 5, 8000);
-- Twee cursussen: een van drie lessen waarvan de laatste maar een plek heeft, en een van een les met een plek.
insert into public.cursussen (id, naam, prijs_cent) values
  ('00000000-0000-0000-0000-0000000000d1', 'Test cursus', 9000),
  ('00000000-0000-0000-0000-0000000000d2', 'Test cursus klein', 4000);
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers, cursus_id) values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a3', now() + interval '30 days', 2, '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a3', now() + interval '44 days', 2, '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000a3', now() + interval '58 days', 1, '00000000-0000-0000-0000-0000000000d1'),
  ('00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000a3', now() + interval '31 days', 1, '00000000-0000-0000-0000-0000000000d2');

create temp table t (naam text primary key, waarde text) on commit drop;
grant all on t to anon, authenticated, service_role;

-- ============ Als bezoeker (anon): tabellen dicht, functies open ============
set local role anon;
do $$ begin
  begin perform 1 from public.klanten; raise exception 'MISLUKT: anon leest klanten';
  exception when insufficient_privilege then raise notice 'OK anon leest de tabel klanten niet'; end;
  begin perform 1 from public.boekingen; raise exception 'MISLUKT: anon leest boekingen';
  exception when insufficient_privilege then raise notice 'OK anon leest de tabel boekingen niet'; end;
  begin insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers) values ('00000000-0000-0000-0000-0000000000a1', now(), 1);
    raise exception 'MISLUKT: anon voegt lesmoment toe';
  exception when insufficient_privilege then raise notice 'OK anon voegt geen lesmoment toe'; end;
  begin perform public.beheer_rooster(); raise exception 'MISLUKT: anon leest het rooster van het beheer';
  exception when insufficient_privilege then raise notice 'OK anon roept beheer_rooster niet aan'; end;
  begin perform privaat.verwerk_betaling(gen_random_uuid(), 'betaald'); raise exception 'MISLUKT: anon verwerkt een betaling rechtstreeks';
  exception when insufficient_privilege then raise notice 'OK anon kan privaat.verwerk_betaling niet aanroepen'; end;
end $$;

select pg_temp.verwacht(jsonb_array_length(public.boek_aanbod() -> 'agenda') >= 8, 'aanbod toont de komende lessen');
select pg_temp.verwacht(not exists (select 1 from jsonb_array_elements(public.boek_aanbod() -> 'agenda') e
  where e ->> 'id' = '00000000-0000-0000-0000-0000000000b9'), 'aanbod toont geen les die al begonnen is');

-- ---- Strippenkaart kopen ----
insert into t select 'bet_kaart_a', pg_temp.server_koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Anna', 'Anna@Example.test ') ->> 'betaling_id';
select pg_temp.verwacht_fout($q$select public.mijn_overzicht(gen_random_uuid())$q$, 'onbekende_code', 'onbekende toegangscode geweigerd');
select pg_temp.verwacht((public.betaling_bekijken((select waarde from t where naam = 'bet_kaart_a')::uuid) ->> 'toegangscode') is null,
  'geen toegangscode op het scherm zolang er niet betaald is');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_a')::uuid, 'betaald') ->> 'status' = 'betaald', 'kaart betaald');
insert into t select 'code_a', public.betaling_bekijken((select waarde from t where naam = 'bet_kaart_a')::uuid) ->> 'toegangscode';
select pg_temp.verwacht((select waarde from t where naam = 'code_a') is not null, 'na betaling komt de toegangscode terug (proefmodus)');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 5, 'nieuwe kaart heeft saldo 5');
select pg_temp.verwacht(
  (public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,geldig_tot}')::timestamptz = now() + interval '12 months',
  'kaart is twaalf maanden geldig vanaf de betaling');

-- Dezelfde betaalmelding komt nog een keer binnen: geen tweede kaart, geen extra strippen.
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_a')::uuid, 'betaald') ->> 'status' = 'betaald', 'dubbele melding geeft dezelfde status');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_a')::uuid, 'mislukt') ->> 'status' = 'betaald', 'late melding "mislukt" draait een betaalde kaart niet terug');
select pg_temp.verwacht(jsonb_array_length(public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) -> 'kaarten') = 1, 'nog steeds één kaart');

-- Mislukte en afgebroken betaling van een kaart: geen kaart.
insert into t select 'bet_kaart_mis', pg_temp.server_koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Anna', 'anna@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_mis')::uuid, 'mislukt') ->> 'status' = 'mislukt', 'kaartbetaling mislukt');
insert into t select 'bet_kaart_afg', pg_temp.server_koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Anna', 'anna@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_afg')::uuid, 'afgebroken') ->> 'status' = 'afgebroken', 'kaartbetaling afgebroken');
select pg_temp.verwacht(jsonb_array_length(public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) -> 'kaarten') = 1, 'mislukt en afgebroken leveren geen kaart op');

-- ---- Boeken met een strip ----
insert into t select 'boeking_a1', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b1') ->> 'boeking_id';
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 4, 'boeken kost één strip');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b1')$q$, 'al_geboekt', 'dezelfde les twee keer boeken geweigerd');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b2')$q$, 'strip_niet_geldig', 'volwassenenkaart geldt niet voor de Kids Studio');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b7')$q$, 'strip_niet_geldig', 'geen strip voor een les waar de kaart niet voor geldt');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b9')$q$, 'les_voorbij', 'een les die al begonnen is, is niet te boeken');

-- ---- Eigen strippenkaart voor kinderen ----
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000bb')$q$, 'strip_niet_geldig', 'volwassenenkaart boekt geen kinderles, ook niet als die les strippen aanneemt');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 4, 'de geweigerde kinderles kostte geen strip');
insert into t select 'bet_kaart_k', pg_temp.server_koop_strippenkaart('00000000-0000-0000-0000-0000000000c6', 'Kim', 'kim@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_kaart_k')::uuid, 'betaald') ->> 'status' = 'betaald', 'kidskaart betaald');
insert into t select 'code_k', public.betaling_bekijken((select waarde from t where naam = 'bet_kaart_k')::uuid) ->> 'toegangscode';
select pg_temp.verwacht(public.mijn_overzicht((select waarde from t where naam = 'code_k')::uuid) #>> '{kaarten,0,doelgroep}' = 'kinderen', 'overzicht toont de doelgroep van de kaart');
select pg_temp.verwacht((public.boek_met_strip((select waarde from t where naam = 'code_k')::uuid, '00000000-0000-0000-0000-0000000000bb') ->> 'boeking_id') is not null, 'kidskaart boekt een kinderles');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_k')::uuid) #>> '{kaarten,0,saldo}')::int = 4, 'kinderles kost een strip van de kidskaart');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_k')::uuid, '00000000-0000-0000-0000-0000000000b1')$q$, 'strip_niet_geldig', 'kidskaart boekt geen les voor volwassenen');
select pg_temp.verwacht(exists (select 1 from jsonb_array_elements(public.boek_aanbod() -> 'kaarten') e where e ->> 'doelgroep' = 'kinderen'), 'aanbod toont de kidskaart met doelgroep');

-- ---- Afzeggen rond de grens van 24 uur (gemeten vanaf de lestijd) ----
insert into t select 'boeking_b3', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b3') ->> 'boeking_id';
insert into t select 'boeking_b4', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b4') ->> 'boeking_id';
insert into t select 'boeking_b5', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b5') ->> 'boeking_id';
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 1, 'vier lessen geboekt, saldo 1');
select pg_temp.verwacht((public.zeg_boeking_af((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_b3')::uuid) ->> 'op_tijd')::boolean,
  'afzeggen 24 uur en 1 minuut vooraf is op tijd');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 2, 'op tijd afgezegd: strip terug');
select pg_temp.verwacht(not (public.zeg_boeking_af((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_b4')::uuid) ->> 'op_tijd')::boolean,
  'afzeggen 23 uur en 59 minuten vooraf is te laat');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 2, 'te laat afgezegd: strip blijft weg');
select pg_temp.verwacht((public.zeg_boeking_af((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_b5')::uuid) ->> 'op_tijd')::boolean,
  'afzeggen precies 24 uur vooraf telt als op tijd');
select pg_temp.verwacht_fout($q$select public.zeg_boeking_af((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_b5')::uuid)$q$, 'niet_af_te_zeggen', 'twee keer afzeggen geeft geen tweede strip');
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 3, 'saldo na de drie afzeggingen is 3');
-- De plek van de te laat afgezegde les komt wel vrij voor een ander.
select pg_temp.verwacht((select (e ->> 'vrij')::int from jsonb_array_elements(public.boek_aanbod() -> 'agenda') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000b4') = 2,
  'na te laat afzeggen is de plek weer vrij');

-- ---- Verzetten ----
insert into t select 'boeking_a8', public.verzet_boeking((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_a1')::uuid, '00000000-0000-0000-0000-0000000000b8') ->> 'boeking_id';
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 3, 'verzetten kost geen extra strip');
insert into t select 'boeking_b4b', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b4') ->> 'boeking_id';
select pg_temp.verwacht_fout($q$select public.verzet_boeking((select waarde from t where naam = 'code_a')::uuid, (select waarde from t where naam = 'boeking_b4b')::uuid, '00000000-0000-0000-0000-0000000000b1')$q$,
  'te_laat_om_te_verzetten', 'binnen 24 uur verzetten geweigerd');
reset role;
select pg_temp.verwacht((select status from public.boekingen where id = (select waarde from t where naam = 'boeking_b4b')::uuid) = 'geboekt',
  'na een geweigerde verzetting staat de oude boeking er nog');
set local role anon;

-- ---- De laatste plek: les b6 heeft één plek ----
insert into t select 'bet_los_b', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b6', 'Bas', 'bas@example.test') ->> 'betaling_id';
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b6')$q$,
  'les_vol', 'een plek die wacht op betaling is bezet voor een ander');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b6', 'Cor', 'cor@example.test')$q$, 'les_vol', 'volle les weigert een losse boeking');
-- Bas breekt af: de plek komt vrij.
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_los_b')::uuid, 'afgebroken') ->> 'status' = 'afgebroken', 'losse les afgebroken');
select pg_temp.verwacht((select (e ->> 'vrij')::int from jsonb_array_elements(public.boek_aanbod() -> 'agenda') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000b6') = 1,
  'na een afgebroken betaling is de plek weer vrij');
-- Bas probeert opnieuw en betaalt.
insert into t select 'bet_los_b2', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b6', 'Bas', 'bas@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_los_b2')::uuid, 'betaald') ->> 'status' = 'betaald', 'losse les betaald');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_los_b2')::uuid, 'betaald') ->> 'status' = 'betaald', 'dubbele melding losse les verandert niets');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000b6' and status = 'geboekt') = 1, 'precies één boeking op de laatste plek');
select pg_temp.verwacht((select count(*) from public.klanten where email = 'bas@example.test') = 1, 'een e-mailadres is één klant');
select pg_temp.verwacht((select count(*) from public.klanten where email = 'anna@example.test') = 1, 'hoofdletters en spaties in het adres maken geen tweede klant');

-- ---- Verlopen betaaltermijn ----
-- Dia houdt een plek vast op b7 (2 plekken), de termijn verstrijkt.
set local role anon;
insert into t select 'bet_los_d', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b7', 'Dia', 'dia@example.test') ->> 'betaling_id';
reset role;
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select waarde from t where naam = 'bet_los_d')::uuid;
set local role anon;
select pg_temp.verwacht(public.betaling_bekijken((select waarde from t where naam = 'bet_los_d')::uuid) ->> 'status' = 'verlopen', 'betaalscherm toont een verlopen termijn');
select pg_temp.verwacht((select (e ->> 'vrij')::int from jsonb_array_elements(public.boek_aanbod() -> 'agenda') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000b7') = 2,
  'een verlopen betaaltermijn houdt geen plek meer vast');
-- De les loopt vol met twee anderen; daarna komt de betaling van Dia alsnog binnen.
insert into t select 'bet_los_e', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b7', 'Eva', 'eva@example.test') ->> 'betaling_id';
insert into t select 'bet_los_f', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b7', 'Fem', 'fem@example.test') ->> 'betaling_id';
select pg_temp.betaal((select waarde from t where naam = 'bet_los_e')::uuid, 'betaald');
select pg_temp.betaal((select waarde from t where naam = 'bet_los_f')::uuid, 'betaald');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_los_d')::uuid, 'betaald') ->> 'status' = 'betaald_na_verlopen',
  'te laat betaald: geen plek, de betaling staat op betaald na verlopen zodat Judith terugstort');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000b7' and status = 'geboekt') = 2, 'de les is niet overboekt');

-- ---- Losse les op tijd afzeggen ----
insert into t select 'code_e', toegangscode::text from public.klanten where email = 'eva@example.test';
set local role anon;
select pg_temp.verwacht((public.zeg_boeking_af((select waarde from t where naam = 'code_e')::uuid,
  (public.mijn_overzicht((select waarde from t where naam = 'code_e')::uuid) #>> '{boekingen,0,id}')::uuid) ->> 'op_tijd')::boolean, 'losse les op tijd afgezegd');
reset role;
select pg_temp.verwacht((select status from public.betalingen where id = (select waarde from t where naam = 'bet_los_e')::uuid) = 'betaald',
  'een afgezegde losse les geeft geen geld terug');

-- ---- Losse les verzetten: de betaling verhuist mee ----
insert into t select 'code_f', toegangscode::text from public.klanten where email = 'fem@example.test';
insert into t select 'boeking_f7', id::text from public.boekingen where klant_id = (select id from public.klanten where email = 'fem@example.test') and status = 'geboekt';
set local role anon;
select pg_temp.verwacht_fout($q$select public.verzet_boeking((select waarde from t where naam = 'code_f')::uuid, (select waarde from t where naam = 'boeking_f7')::uuid, '00000000-0000-0000-0000-0000000000b2')$q$,
  'andere_prijs', 'losse les verzetten naar een les met een andere prijs geweigerd');
select pg_temp.verwacht(public.mijn_overzicht((select waarde from t where naam = 'code_f')::uuid) #>> '{boekingen,0,status}' = 'geboekt', 'na de geweigerde verzetting staat de losse les er nog');
insert into t select 'boeking_fc', public.verzet_boeking((select waarde from t where naam = 'code_f')::uuid, (select waarde from t where naam = 'boeking_f7')::uuid, '00000000-0000-0000-0000-0000000000bc') ->> 'boeking_id';
reset role;
select pg_temp.verwacht((select status from public.boekingen where id = (select waarde from t where naam = 'boeking_f7')::uuid) = 'afgezegd', 'de oude losse les is afgezegd');
select pg_temp.verwacht((select status || '/' || betaalwijze from public.boekingen where id = (select waarde from t where naam = 'boeking_fc')::uuid) = 'geboekt/los', 'de nieuwe les is geboekt als losse les');
select pg_temp.verwacht((select boeking_id::text || status from public.betalingen where id = (select waarde from t where naam = 'bet_los_f')::uuid) = (select waarde from t where naam = 'boeking_fc') || 'betaald',
  'de betaling hoort nu bij de nieuwe les en is niet teruggeboekt');
select pg_temp.verwacht((select count(*) from public.betalingen where klant_id = (select id from public.klanten where email = 'fem@example.test')) = 1, 'verzetten maakt geen tweede betaling');
update public.lesmomenten set begint_op = now() + interval '23 hours' where id = '00000000-0000-0000-0000-0000000000bc';
set local role anon;
select pg_temp.verwacht_fout($q$select public.verzet_boeking((select waarde from t where naam = 'code_f')::uuid, (select waarde from t where naam = 'boeking_fc')::uuid, '00000000-0000-0000-0000-0000000000b1')$q$,
  'te_laat_om_te_verzetten', 'losse les binnen 24 uur verzetten geweigerd');
reset role;

-- Een andere cursist kan de boeking van Anna niet afzeggen.
set local role anon;
select pg_temp.verwacht_fout($q$select public.zeg_boeking_af((select waarde from t where naam = 'code_e')::uuid, (select waarde from t where naam = 'boeking_a8')::uuid)$q$,
  'boeking_onbekend', 'met de code van een ander zeg je geen boeking af');
reset role;

-- ---- Kaart die verloopt tussen boeken en lesdatum ----
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers) values
  ('00000000-0000-0000-0000-0000000000ba', '00000000-0000-0000-0000-0000000000a1', now() + interval '28 days', 2);
update public.strippenkaarten set geldig_tot = now() + interval '10 days'
  where klant_id = (select id from public.klanten where email = 'anna@example.test') and status = 'actief';
set local role anon;
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000ba')$q$,
  'kaart_verlopen_op_lesdag', 'kaart die voor de lesdag verloopt, boekt die les niet');
insert into t select 'boeking_a1b', public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b1') ->> 'boeking_id';
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,saldo}')::int = 1, 'een les binnen de geldigheid boekt wel (saldo 1)');
reset role;
update public.strippenkaarten set geldig_tot = now() - interval '1 day'
  where klant_id = (select id from public.klanten where email = 'anna@example.test') and status = 'actief';
set local role anon;
select pg_temp.verwacht((public.mijn_overzicht((select waarde from t where naam = 'code_a')::uuid) #>> '{kaarten,0,verlopen}')::boolean, 'overzicht toont de kaart als verlopen');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_a')::uuid, '00000000-0000-0000-0000-0000000000b3')$q$,
  'kaart_verlopen_op_lesdag', 'met een verlopen kaart boek je niet, ook al staan er strippen op');
reset role;

-- ============ Beheer ============
-- Eigen testbeheerder binnen deze transactie: sinds 20261202000200 telt een adres op de beheerderslijst alleen
-- met een bevestigd account erbij, dus de claim moet bij een echte gebruiker horen.
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('0e000000-0000-4000-8000-0000000000be', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'test-beheerder@example.test', now(), '{}')
  on conflict do nothing;
insert into public.beheerders (email) values ('test-beheerder@example.test') on conflict do nothing;
-- Bestaat de testbeheerder lokaal al (stack van boeken), dan geldt die gebruiker.
insert into t (naam, waarde) select 'beheerder_id', id::text from auth.users where email = 'test-beheerder@example.test';
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"iemand@example.com","role":"authenticated"}', true);
select pg_temp.verwacht((select count(*) from public.klanten) = 0, 'ingelogde niet-beheerder ziet geen klanten');
select pg_temp.verwacht((select count(*) from public.boekingen) = 0, 'ingelogde niet-beheerder ziet geen boekingen');
select pg_temp.verwacht_fout($q$select public.beheer_rooster()$q$, 'geen_beheerder', 'niet-beheerder krijgt het rooster niet');
select pg_temp.verwacht_fout($q$select public.beheer_les_verplaatsen('00000000-0000-0000-0000-0000000000b8', now() + interval '20 days')$q$, 'geen_beheerder', 'niet-beheerder verplaatst geen les');
do $$ begin
  begin insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers) values ('00000000-0000-0000-0000-0000000000a1', now() + interval '40 days', 4);
    raise exception 'MISLUKT: niet-beheerder voegt lesmoment toe';
  exception when insufficient_privilege then raise notice 'OK niet-beheerder voegt geen lesmoment toe'; end;
  begin update public.klanten set voornaam = 'x'; raise exception 'MISLUKT: ingelogd wijzigt klanten';
  exception when insufficient_privilege then raise notice 'OK ook een beheerder wijzigt klanten niet rechtstreeks'; end;
end $$;

select set_config('request.jwt.claims', json_build_object('sub', (select waarde from t where naam = 'beheerder_id'),
  'email', 'test-beheerder@example.test', 'role', 'authenticated')::text, true);
select pg_temp.verwacht((select count(*) from public.klanten) >= 5, 'beheerder ziet de klanten');
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers) values ('00000000-0000-0000-0000-0000000000a1', now() + interval '40 days', 4);
select pg_temp.verwacht(true, 'beheerder voegt een lesmoment toe');
select pg_temp.verwacht(exists (select 1 from jsonb_array_elements(public.beheer_rooster()) m, jsonb_array_elements(m -> 'deelnemers') d
  where m ->> 'id' = '00000000-0000-0000-0000-0000000000b6' and d ->> 'voornaam' = 'Bas'), 'rooster toont de deelnemerslijst');
-- Niet gekomen: strip blijft weg.
select public.beheer_niet_gekomen((select waarde from t where naam = 'boeking_b4b')::uuid);
select pg_temp.verwacht((select status from public.boekingen where id = (select waarde from t where naam = 'boeking_b4b')::uuid) = 'niet_gekomen', 'niet gekomen vastgelegd');
select pg_temp.verwacht(privaat.is_beheerder(), 'beheerder herkend');
-- De docent verplaatst les b8 (één aanmelding): Anna verhuist mee en haar strip blijft gebruikt.
insert into t select 'b8_oud', begint_op::text from public.lesmomenten where id = '00000000-0000-0000-0000-0000000000b8';
select pg_temp.verwacht(public.beheer_les_verplaatsen('00000000-0000-0000-0000-0000000000b8',
  date_trunc('hour', now()) + interval '45 days') = 1, 'les verplaatst door de docent, één deelnemer verhuist mee');
reset role;
select pg_temp.verwacht((select begint_op from public.lesmomenten where id = '00000000-0000-0000-0000-0000000000b8') = date_trunc('hour', now()) + interval '45 days',
  'de les staat op het nieuwe moment');
select pg_temp.verwacht(exists (select 1 from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000b8'
  and klant_id = (select id from public.klanten where email = 'anna@example.test') and status = 'geboekt'), 'Anna staat nog geboekt op de verplaatste les');
select pg_temp.verwacht(privaat.saldo((select id from public.strippenkaarten where klant_id = (select id from public.klanten where email = 'anna@example.test') and status = 'actief')) = 1,
  'niet gekomen kost de strip, verplaatsen geeft geen strip terug (saldo 1)');
select pg_temp.verwacht(not exists (select 1 from public.betalingen where status = 'terug_te_betalen'), 'er bestaat geen status terug te betalen meer');
-- Een les met meer dan twee aanmeldingen gaat door en is niet te verplaatsen.
insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
  select '00000000-0000-0000-0000-0000000000b8', id, 'los', 'geboekt' from public.klanten
  where email in ('eva@example.test', 'fem@example.test');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select waarde from t where naam = 'beheerder_id'),
  'email', 'test-beheerder@example.test', 'role', 'authenticated')::text, true);
select pg_temp.verwacht_fout($q$select public.beheer_les_verplaatsen('00000000-0000-0000-0000-0000000000b8', now() + interval '50 days')$q$,
  'te_veel_aanmeldingen', 'les met drie aanmeldingen verplaatsen geweigerd');
reset role;

-- Boekhouding van de strippen: het saldo is nooit negatief en nooit hoger dan de kaart.
select pg_temp.verwacht(not exists (select 1 from public.strippenkaarten k where privaat.saldo(k.id) < 0 or privaat.saldo(k.id) > k.strippen_totaal),
  'geen kaart met een saldo onder nul of boven het totaal');

-- ============ Cursus als pakket ============
set local role anon;
select pg_temp.verwacht((select jsonb_array_length(e -> 'lessen') = 3 and (e ->> 'vrij')::int = 1 and (e ->> 'prijs_cent')::int = 9000
  from jsonb_array_elements(public.boek_aanbod() -> 'cursussen') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000d1'),
  'aanbod toont de cursus met drie lessen, de prijs en het kleinste aantal vrije plekken');
select pg_temp.verwacht(not exists (select 1 from jsonb_array_elements(public.boek_aanbod() -> 'agenda') e
  where e ->> 'id' = '00000000-0000-0000-0000-0000000000e1'), 'een les uit een cursus staat niet in de agenda');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000e1', 'Ina', 'ina@example.test')$q$, 'alleen_als_cursus', 'een les uit een cursus is niet los te boeken');
select pg_temp.verwacht_fout($q$select public.boek_met_strip((select waarde from t where naam = 'code_k')::uuid, '00000000-0000-0000-0000-0000000000e1')$q$, 'alleen_als_cursus', 'een les uit een cursus is niet met een strip te boeken');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_cursus(gen_random_uuid(), 'Ina', 'ina@example.test')$q$, 'cursus_onbekend', 'onbekende cursus geweigerd');

-- Ina begint te betalen: in alle drie de lessen staat een plek voor haar klaar.
insert into t select 'bet_c1', pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Ina', 'ina@example.test') ->> 'betaling_id';
select pg_temp.verwacht((public.betaling_bekijken((select waarde from t where naam = 'bet_c1')::uuid) ->> 'bedrag_cent')::int = 9000
  and (public.betaling_bekijken((select waarde from t where naam = 'bet_c1')::uuid) ->> 'aantal_lessen')::int = 3, 'betaalscherm toont de cursusprijs en drie lessen');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Jan', 'jan@example.test')$q$, 'cursus_vol', 'een plek die wacht op betaling houdt de cursus vol voor een ander');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Ina', 'ina@example.test')$q$, 'al_geboekt', 'twee keer dezelfde cursus boeken geweigerd');
-- Ina breekt af: alle plekken komen vrij.
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_c1')::uuid, 'afgebroken') ->> 'status' = 'afgebroken', 'cursusbetaling afgebroken');
select pg_temp.verwacht((select (e ->> 'vrij')::int from jsonb_array_elements(public.boek_aanbod() -> 'cursussen') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000d1') = 1,
  'na een afgebroken betaling is de plek in de cursus weer vrij');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where klant_id = (select id from public.klanten where email = 'ina@example.test') and status <> 'vervallen') = 0,
  'afgebroken cursus laat geen boekingen achter');
-- Ina probeert opnieuw en betaalt.
set local role anon;
insert into t select 'bet_c2', pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Ina', 'ina@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_c2')::uuid, 'betaald') ->> 'status' = 'betaald', 'cursus betaald');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_c2')::uuid, 'betaald') ->> 'status' = 'betaald', 'dubbele melding van de cursusbetaling verandert niets');
insert into t select 'code_i', public.betaling_bekijken((select waarde from t where naam = 'bet_c2')::uuid) ->> 'toegangscode';
select pg_temp.verwacht(jsonb_array_length(public.mijn_overzicht((select waarde from t where naam = 'code_i')::uuid) -> 'boekingen') = 3, 'Mijn lessen toont de drie lessen van de cursus');
select pg_temp.verwacht(not (public.mijn_overzicht((select waarde from t where naam = 'code_i')::uuid) #>> '{boekingen,0,kan_afzeggen}')::boolean
  and public.mijn_overzicht((select waarde from t where naam = 'code_i')::uuid) #>> '{boekingen,0,betaalwijze}' = 'cursus', 'een cursusles is in Mijn lessen niet af te zeggen');
insert into t select 'boeking_i1', public.mijn_overzicht((select waarde from t where naam = 'code_i')::uuid) #>> '{boekingen,0,id}';
select pg_temp.verwacht_fout($q$select public.zeg_boeking_af((select waarde from t where naam = 'code_i')::uuid, (select waarde from t where naam = 'boeking_i1')::uuid)$q$, 'cursusles_vast', 'een cursusles zelf afzeggen geweigerd');
select pg_temp.verwacht_fout($q$select public.verzet_boeking((select waarde from t where naam = 'code_i')::uuid, (select waarde from t where naam = 'boeking_i1')::uuid, '00000000-0000-0000-0000-0000000000b1')$q$, 'cursusles_vast', 'een cursusles verzetten geweigerd');
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Jan', 'jan@example.test')$q$, 'cursus_vol', 'volle cursus weigert een nieuwe deelnemer');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where deelname_id is not null and status = 'geboekt' and betaalwijze = 'cursus'
  and klant_id = (select id from public.klanten where email = 'ina@example.test')) = 3, 'drie cursuslessen geboekt op een deelname');
select pg_temp.verwacht((select count(*) from public.betalingen where status = 'betaald' and soort = 'cursus' and bedrag_cent = 9000
  and klant_id = (select id from public.klanten where email = 'ina@example.test')) = 1, 'een betaling voor de hele cursus');
select pg_temp.verwacht((select count(*) from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000e3' and status = 'geboekt') = 1, 'de les met een plek is niet overboekt');

-- Te laat betaald terwijl de plek intussen weg is: geld terug.
set local role anon;
insert into t select 'bet_c3', pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d2', 'Kas', 'kas@example.test') ->> 'betaling_id';
reset role;
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select waarde from t where naam = 'bet_c3')::uuid;
set local role anon;
insert into t select 'bet_c4', pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d2', 'Lot', 'lot@example.test') ->> 'betaling_id';
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_c4')::uuid, 'betaald') ->> 'status' = 'betaald', 'na een verlopen termijn boekt een ander de vrijgekomen cursusplek');
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_c3')::uuid, 'betaald') ->> 'status' = 'betaald_na_verlopen',
  'te laat betaald voor een cursus: geen plek, betaald na verlopen');
reset role;
select pg_temp.verwacht((select count(*) from public.boekingen where lesmoment_id = '00000000-0000-0000-0000-0000000000e4' and status = 'geboekt') = 1, 'de kleine cursus is niet overboekt');

-- Een cursus die al begonnen is, is niet meer te boeken en staat niet meer in het aanbod.
update public.lesmomenten set begint_op = now() - interval '1 hour' where id = '00000000-0000-0000-0000-0000000000e1';
set local role anon;
select pg_temp.verwacht_fout($q$select pg_temp.server_boek_cursus('00000000-0000-0000-0000-0000000000d1', 'Mo', 'mo@example.test')$q$, 'cursus_gestart', 'een begonnen cursus is niet te boeken');
select pg_temp.verwacht(not exists (select 1 from jsonb_array_elements(public.boek_aanbod() -> 'cursussen') e where e ->> 'id' = '00000000-0000-0000-0000-0000000000d1'),
  'een begonnen cursus staat niet meer in het aanbod');
do $$ begin
  begin perform 1 from public.cursusdeelnames; raise exception 'MISLUKT: anon leest cursusdeelnames';
  exception when insufficient_privilege then raise notice 'OK anon leest de tabel cursusdeelnames niet'; end;
end $$;
reset role;

-- ============ Buiten proefmodus ============
update public.boek_instellingen set proefmodus = false;
set local role anon;
insert into t select 'bet_echt', pg_temp.server_boek_losse_les('00000000-0000-0000-0000-0000000000b1', 'Hans', 'hans@example.test') ->> 'betaling_id';
select pg_temp.verwacht((public.betaling_bekijken((select waarde from t where naam = 'bet_kaart_a')::uuid) ->> 'toegangscode') is null, 'buiten proefmodus komt de toegangscode nooit op het scherm');
reset role;

-- ============ Mollie (migratie 20261202000100) ============
select pg_temp.verwacht(to_regprocedure('public.proef_betaling_afronden(uuid, text)') is null, 'nagebootst betalen bestaat niet in de migraties');
select pg_temp.verwacht((select pg_get_expr(adbin, adrelid) from pg_attrdef
  where adrelid = 'public.boek_instellingen'::regclass and adnum = (select attnum from pg_attribute
    where attrelid = 'public.boek_instellingen'::regclass and attname = 'betaaltermijn_minuten')) = '20',
  'de betaaltermijn staat standaard op 20 minuten, langer dan de 15 van Mollie');

-- Bezoekers en ingelogden kunnen niet meer rechtstreeks boeken of betalingen verwerken.
do $$
declare r text; f text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    foreach f in array array[
      $q$select public.boek_losse_les('00000000-0000-0000-0000-0000000000b1', 'X', 'x@example.test')$q$,
      $q$select public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'X', 'x@example.test')$q$,
      $q$select public.boek_cursus('00000000-0000-0000-0000-0000000000d2', 'X', 'x@example.test')$q$,
      $q$select public.betaling_koppel_mollie(gen_random_uuid(), 'tr_abcdef', 'https://www.mollie.com/checkout/x')$q$,
      $q$select public.betaling_start_mislukt(gen_random_uuid())$q$,
      $q$select public.betaling_verwerk_mollie('tr_abcdef', 'betaald', 100)$q$] loop
      execute format('set local role %I', r);
      begin
        execute f;
        raise exception 'MISLUKT: % mag %', r, f;
      exception when insufficient_privilege then null;
      end;
      reset role;
    end loop;
    raise notice 'OK % kan niet rechtstreeks boeken, kopen of betalingen verwerken', r;
  end loop;
end $$;

-- De service-rol (de Edge Function) mag dat wel.
set local role service_role;
insert into t select 'bet_m1', public.boek_losse_les('00000000-0000-0000-0000-0000000000bc', 'Nel', 'nel@example.test') ->> 'betaling_id';
select pg_temp.verwacht((select waarde from t where naam = 'bet_m1') is not null, 'service-rol boekt een losse les');

-- Koppelen aan Mollie: id en betaallink, en de betaallink alleen zolang de betaling openstaat.
select public.betaling_koppel_mollie((select waarde from t where naam = 'bet_m1')::uuid, 'tr_Test0001', 'https://www.mollie.com/checkout/test-1');
select pg_temp.verwacht(public.betaling_bekijken((select waarde from t where naam = 'bet_m1')::uuid) ->> 'checkout_url' = 'https://www.mollie.com/checkout/test-1',
  'betaalscherm geeft de betaallink van een open betaling');
select pg_temp.verwacht_fout($q$select public.betaling_koppel_mollie((select waarde from t where naam = 'bet_m1')::uuid, 'tr_Test0002', 'https://www.mollie.com/checkout/test-2')$q$,
  'betaling_niet_te_koppelen', 'een betaling koppel je maar één keer');
select pg_temp.verwacht_fout($q$select public.betaling_verwerk_mollie('tr_Onbekend', 'betaald', 2500)$q$, 'betaling_onbekend', 'onbekend Mollie-id geweigerd');
select pg_temp.verwacht_fout($q$select public.betaling_verwerk_mollie('tr_Test0001', 'betaald', 1)$q$, 'bedrag_klopt_niet', 'ander bedrag bij Mollie geweigerd');

-- Mollie meldt betaald: eerste keer met de gegevens voor de mail, tweede keer niets nieuws.
insert into t select 'mollie_1', public.betaling_verwerk_mollie('tr_Test0001', 'betaald', 2500)::text;
select pg_temp.verwacht((select waarde::jsonb ->> 'status' = 'betaald' and (waarde::jsonb ->> 'nieuw_betaald')::boolean
  and waarde::jsonb ->> 'email' = 'nel@example.test' and waarde::jsonb ->> 'toegangscode' is not null from t where naam = 'mollie_1'),
  'eerste melding betaald geeft de gegevens voor de bevestigingsmail');
select pg_temp.verwacht(not (public.betaling_verwerk_mollie('tr_Test0001', 'betaald', 2500) ->> 'nieuw_betaald')::boolean, 'tweede melding betaald stuurt geen tweede mail');
select pg_temp.verwacht(public.betaling_bekijken((select waarde from t where naam = 'bet_m1')::uuid) ->> 'checkout_url' is null, 'na betaling geen betaallink meer');
select pg_temp.verwacht(public.betaling_verwerk_mollie('tr_Test0001', 'mislukt', 2500) ->> 'status' = 'betaald', 'late melding mislukt draait een betaling niet terug');

-- Chargeback.
select pg_temp.verwacht(public.betaling_verwerk_mollie('tr_Test0001', 'teruggeboekt', 2500) ->> 'status' = 'teruggeboekt', 'chargeback zet de betaling op teruggeboekt');

-- Mollie kon de betaling niet aanmaken: de plek komt meteen vrij.
insert into t select 'bet_m2', public.boek_losse_les('00000000-0000-0000-0000-0000000000b4', 'Nel', 'nel@example.test') ->> 'betaling_id';
select pg_temp.verwacht(public.betaling_start_mislukt((select waarde from t where naam = 'bet_m2')::uuid) = 'mislukt', 'start bij Mollie mislukt');
reset role;
select pg_temp.verwacht((select b.status from public.boekingen b join public.betalingen p on p.boeking_id = b.id
  where p.id = (select waarde from t where naam = 'bet_m2')::uuid) = 'vervallen', 'na een mislukte start is de plek weer vrij');

-- Wij sluiten een verlopen poging af en daarna komt het geld toch binnen.
set local role service_role;
insert into t select 'bet_m3', public.boek_losse_les('00000000-0000-0000-0000-0000000000b3', 'Nel', 'nel@example.test') ->> 'betaling_id';
select public.betaling_koppel_mollie((select waarde from t where naam = 'bet_m3')::uuid, 'tr_Test0003', 'https://www.mollie.com/checkout/test-3');
reset role;
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select waarde from t where naam = 'bet_m3')::uuid;
set local role service_role;
insert into t select 'bet_m4', public.boek_losse_les('00000000-0000-0000-0000-0000000000b3', 'Nel', 'nel@example.test') ->> 'betaling_id';
reset role;
select pg_temp.verwacht((select status from public.betalingen where id = (select waarde from t where naam = 'bet_m3')::uuid) = 'verlopen', 'een nieuwe poging sluit de oude als verlopen af');
set local role service_role;
select pg_temp.verwacht(public.betaling_verwerk_mollie('tr_Test0003', 'betaald', (select bedrag_cent from public.betalingen where mollie_id = 'tr_Test0003')) ->> 'status' = 'betaald_na_verlopen',
  'geld voor een afgesloten poging komt op betaald na verlopen');

-- Een strippenkaart houdt geen plek vast en wordt ook bij late betaling actief.
insert into t select 'bet_m5', public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Oda', 'oda@example.test') ->> 'betaling_id';
reset role;
update public.betalingen set verloopt_op = now() - interval '1 minute' where id = (select waarde from t where naam = 'bet_m5')::uuid;
select pg_temp.verwacht(pg_temp.betaal((select waarde from t where naam = 'bet_m5')::uuid, 'betaald') ->> 'status' = 'betaald', 'late betaling van een strippenkaart telt gewoon');
select pg_temp.verwacht((select k.status from public.strippenkaarten k join public.betalingen p on p.kaart_id = k.id
  where p.id = (select waarde from t where naam = 'bet_m5')::uuid) = 'actief', 'de laat betaalde kaart is actief');

-- Grens: hooguit drie openstaande betalingen per e-mailadres.
set local role service_role;
select public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Pim', 'pim@example.test');
select public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Pim', 'pim@example.test');
select public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Pim', 'pim@example.test');
select pg_temp.verwacht_fout($q$select public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Pim', 'Pim@example.test')$q$,
  'te_veel_open', 'een vierde openstaande betaling op hetzelfde adres geweigerd');
select pg_temp.verwacht_fout($q$select public.boek_cursus('00000000-0000-0000-0000-0000000000d2', 'Pim', 'pim@example.test')$q$,
  'te_veel_open', 'de grens geldt ook voor een cursus');
select pg_temp.verwacht((public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Ria', 'ria@example.test') ->> 'betaling_id') is not null,
  'een ander adres kan gewoon kopen');
reset role;
update public.betalingen set verloopt_op = now() - interval '1 minute'
  where klant_id = (select id from public.klanten where email = 'pim@example.test');
set local role service_role;
select pg_temp.verwacht((public.koop_strippenkaart('00000000-0000-0000-0000-0000000000c5', 'Pim', 'pim@example.test') ->> 'betaling_id') is not null,
  'verlopen betalingen tellen niet mee voor de grens');
reset role;

select pg_temp.verwacht(not exists (select 1 from public.strippenkaarten k where privaat.saldo(k.id) < 0 or privaat.saldo(k.id) > k.strippen_totaal),
  'ook na alle Mollie-gevallen geen kaart met een saldo onder nul of boven het totaal');

rollback;

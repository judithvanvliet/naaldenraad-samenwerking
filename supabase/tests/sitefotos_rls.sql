-- RLS-controle sitefotos (release 3). Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/sitefotos_rls.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
begin;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('e1000000-0000-4000-8000-0000000000be', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-test-beheerder@example.com', now());
insert into public.beheerders (email) values ('rls-test-beheerder@example.com');
-- Startsituatie: 2 seedfoto's (beide zichtbaar) + 1 uitgezette.
insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, zichtbaar, volgorde)
  values ('aaaaaaaa-0000-4000-8000-000000000003.jpg', 'Uitgezette foto', now(), false, 3);

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

select pg_temp.verwacht((select count(*) from public.sitefotos where foto_pad like '5f0d7a10-%') = 2, 'seed: 2 startfoto''s aanwezig');

-- anon
set local role anon;
select pg_temp.verwacht((select count(*) from public.sitefotos) = 2, 'anon ziet alleen zichtbare foto''s (2)');
select pg_temp.verwacht(not exists (select 1 from public.sitefotos where foto_alt = 'Uitgezette foto'), 'anon ziet uitgezette foto niet');
do $$ begin
  begin insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, volgorde)
      values ('bbbbbbbb-0000-4000-8000-000000000001.webp', 'x', now(), 50);
    raise exception 'MISLUKT: anon kon toevoegen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet toevoegen'; end;
  begin update public.sitefotos set foto_alt = 'gehackt'; raise exception 'MISLUKT: anon kon wijzigen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet wijzigen'; end;
  begin delete from public.sitefotos; raise exception 'MISLUKT: anon kon verwijderen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet verwijderen'; end;
  begin perform public.wissel_sitefotos(gen_random_uuid(), gen_random_uuid()); raise exception 'MISLUKT: anon kon wisselen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet wisselen'; end;
  begin perform foto_toestemming_op from public.sitefotos; raise exception 'MISLUKT: anon leest toestemmingsmoment';
  exception when insufficient_privilege then raise notice 'OK anon leest foto_toestemming_op niet'; end;
end $$;
reset role;

-- ingelogd, geen beheerder
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"iemand@example.com","role":"authenticated"}', true);
select pg_temp.verwacht((select count(*) from public.sitefotos) = 2, 'niet-beheerder ziet alleen zichtbare foto''s');
update public.sitefotos set foto_alt = 'gehackt';
select pg_temp.verwacht(not exists (select 1 from public.sitefotos where foto_alt = 'gehackt'), 'niet-beheerder wijzigt niets');
delete from public.sitefotos;
select pg_temp.verwacht((select count(*) from public.sitefotos) = 2, 'niet-beheerder verwijdert niets');
select public.wissel_sitefotos(
  (select id from public.sitefotos where volgorde = 1),
  (select id from public.sitefotos where volgorde = 2));
reset role;
select pg_temp.verwacht((select foto_pad from public.sitefotos where volgorde = 1) like '%000000000001.webp', 'niet-beheerder wisselt niets');
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"iemand@example.com","role":"authenticated"}', true);
do $$ begin
  begin insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, volgorde)
      values ('bbbbbbbb-0000-4000-8000-000000000001.webp', 'x', now(), 50);
    raise exception 'MISLUKT: niet-beheerder kon toevoegen';
  exception when insufficient_privilege then raise notice 'OK niet-beheerder kan niet toevoegen'; end;
end $$;
reset role;

-- beheerder
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000be","email":"rls-test-beheerder@example.com","role":"authenticated"}', true);
select pg_temp.verwacht((select count(*) from public.sitefotos) = 3, 'beheerder ziet ook uitgezette foto (3)');
select public.wissel_sitefotos(
  (select id from public.sitefotos where volgorde = 1),
  (select id from public.sitefotos where volgorde = 2));
select pg_temp.verwacht((select foto_pad from public.sitefotos where volgorde = 1) like '%000000000002.webp', 'beheerder wisselt volgorde (deferred unique)');
update public.sitefotos set foto_alt = 'Nieuwe beschrijving' where volgorde = 3;
select pg_temp.verwacht(exists (select 1 from public.sitefotos where foto_alt = 'Nieuwe beschrijving'), 'beheerder wijzigt beschrijving');
insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, volgorde)
  select format('cccccccc-0000-4000-8000-%s.webp', lpad(i::text, 12, '0')), 'Foto ' || i, now(), 10 + i
  from generate_series(1, 9) as i;
select pg_temp.verwacht((select count(*) from public.sitefotos) = 12, 'beheerder voegt toe tot 12');
do $$ begin
  begin insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, volgorde)
      values ('dddddddd-0000-4000-8000-000000000013.webp', 'Dertien', now(), 99);
    raise exception 'MISLUKT: dertiende foto toegestaan';
  exception when check_violation then raise notice 'OK dertiende foto geweigerd'; end;
  begin update public.sitefotos set foto_pad = '../geheim.html' where volgorde = 3; raise exception 'MISLUKT: vreemd fotopad toegestaan';
  exception when check_violation then raise notice 'OK vreemd fotopad geweigerd'; end;
  begin update public.sitefotos set foto_alt = '' where volgorde = 3; raise exception 'MISLUKT: lege alt-tekst toegestaan';
  exception when check_violation then raise notice 'OK lege alt-tekst geweigerd'; end;
  begin update public.sitefotos set foto_alt = repeat('a', 151) where volgorde = 3; raise exception 'MISLUKT: te lange alt-tekst';
  exception when check_violation then raise notice 'OK alt-tekst > 150 tekens geweigerd'; end;
  begin update public.sitefotos set foto_toestemming_op = null where volgorde = 3; raise exception 'MISLUKT: foto zonder toestemming';
  exception when not_null_violation then raise notice 'OK foto zonder toestemmingsmoment geweigerd'; end;
end $$;
delete from public.sitefotos where volgorde = 3;
select pg_temp.verwacht((select count(*) from public.sitefotos) = 11, 'beheerder verwijdert foto');
reset role;

rollback;

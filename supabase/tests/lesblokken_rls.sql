-- RLS-controle lesblokken en bucket lesfotos. Alleen lokaal draaien; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/lesblokken_rls.sql
-- Elke regel "OK ..." is een geslaagde controle; een fout stopt het script.
begin;

insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
  ('e1000000-0000-4000-8000-0000000000be', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-test-beheerder@example.com', now());
insert into public.beheerders (email) values ('rls-test-beheerder@example.com');
update public.lesblokken set zichtbaar = false where titel = 'Upcycling';

create or replace function pg_temp.verwacht(ok boolean, wat text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'MISLUKT: %', wat; end if;
  raise notice 'OK %', wat;
end $$;

-- anon
set local role anon;
select pg_temp.verwacht((select count(*) from public.lesblokken) = 3, 'anon ziet alleen zichtbare blokken (3)');
select pg_temp.verwacht(not exists (select 1 from public.lesblokken where titel = 'Upcycling'), 'anon ziet uitgezet blok niet');
do $$ begin
  begin insert into public.lesblokken (titel, tekst, volgorde) values ('x', 'y', 99); raise exception 'MISLUKT: anon kon toevoegen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet toevoegen'; end;
  begin update public.lesblokken set tekst = 'gehackt'; raise exception 'MISLUKT: anon kon wijzigen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet wijzigen'; end;
  begin perform public.wissel_lesblokken(gen_random_uuid(), gen_random_uuid()); raise exception 'MISLUKT: anon kon wisselen';
  exception when insufficient_privilege then raise notice 'OK anon kan niet wisselen'; end;
  begin perform foto_toestemming_op from public.lesblokken; raise exception 'MISLUKT: anon leest toestemmingsmoment';
  exception when insufficient_privilege then raise notice 'OK anon leest foto_toestemming_op niet'; end;
end $$;
reset role;

-- ingelogd, geen beheerder
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"iemand@example.com","role":"authenticated"}', true);
select pg_temp.verwacht((select count(*) from public.lesblokken) = 3, 'niet-beheerder ziet alleen zichtbare blokken');
update public.lesblokken set tekst = 'gehackt';
select pg_temp.verwacht(not exists (select 1 from public.lesblokken where tekst = 'gehackt'), 'niet-beheerder wijzigt niets');
delete from public.lesblokken;
select pg_temp.verwacht((select count(*) from public.lesblokken) = 3, 'niet-beheerder verwijdert niets');
do $$ begin
  begin insert into public.lesblokken (titel, tekst, volgorde) values ('x', 'y', 99); raise exception 'MISLUKT: niet-beheerder kon toevoegen';
  exception when insufficient_privilege then raise notice 'OK niet-beheerder kan niet toevoegen'; end;
  begin insert into storage.objects (bucket_id, name) values ('lesfotos', 'nep.webp'); raise exception 'MISLUKT: niet-beheerder kon uploaden';
  exception when insufficient_privilege then raise notice 'OK niet-beheerder kan niet uploaden'; end;
end $$;
reset role;

-- beheerder
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"e1000000-0000-4000-8000-0000000000be","email":"rls-test-beheerder@example.com","role":"authenticated"}', true);
select pg_temp.verwacht((select count(*) from public.lesblokken) = 4, 'beheerder ziet ook uitgezette blokken (4)');
select public.wissel_lesblokken(
  (select id from public.lesblokken where volgorde = 1),
  (select id from public.lesblokken where volgorde = 2));
select pg_temp.verwacht((select titel from public.lesblokken where volgorde = 1) = 'Werken aan je eigen project', 'beheerder wisselt volgorde');
insert into public.lesblokken (titel, tekst, volgorde) values ('Vijf', 'tekst', 5), ('Zes', 'tekst', 6);
select pg_temp.verwacht((select count(*) from public.lesblokken) = 6, 'beheerder voegt toe tot 6');
do $$ begin
  begin insert into public.lesblokken (titel, tekst, volgorde) values ('Zeven', 'tekst', 7); raise exception 'MISLUKT: zevende blok toegestaan';
  exception when check_violation then raise notice 'OK zevende blok geweigerd'; end;
  begin update public.lesblokken set foto_pad = '00000000-0000-0000-0000-000000000000.webp' where titel = 'Vijf';
    raise exception 'MISLUKT: foto zonder alt/toestemming toegestaan';
  exception when check_violation then raise notice 'OK foto zonder alt-tekst en toestemming geweigerd'; end;
  begin update public.lesblokken set foto_pad = '../geheim.html', foto_alt = 'a', foto_toestemming_op = now() where titel = 'Vijf';
    raise exception 'MISLUKT: vreemd fotopad toegestaan';
  exception when check_violation then raise notice 'OK vreemd fotopad geweigerd'; end;
  begin update public.lesblokken set titel = repeat('a', 41) where titel = 'Vijf'; raise exception 'MISLUKT: te lange titel';
  exception when check_violation then raise notice 'OK titel > 40 tekens geweigerd'; end;
end $$;
insert into storage.objects (bucket_id, name) values ('lesfotos', 'rls-test.webp');
select pg_temp.verwacht(exists (select 1 from storage.objects where name = 'rls-test.webp'), 'beheerder mag uploaden en zien');
reset role;
set local role anon;
select pg_temp.verwacht((select count(*) from storage.objects where bucket_id = 'lesfotos') = 0, 'anon kan de bucket niet opsommen');
reset role;

-- De Edge Function schrijft als service_role: de check-functie in schema privaat moet dan werken.
set local role service_role;
insert into public.aanmeldingen (voornaam, email, interesses, toestemming_versie)
  values ('Test', 'rls-service@example.test', array['Werken aan je eigen project'], 'test');
reset role;
select pg_temp.verwacht(exists (select 1 from public.aanmeldingen where email = 'rls-service@example.test'), 'service-rol schrijft aanmelding met nieuwe titel');
select pg_temp.verwacht(not exists (
  select 1 from pg_constraint where conrelid = 'public.aanmeldingen'::regclass and pg_get_constraintdef(oid) ilike '%De basis%'),
  'oude vaste interesse-lijst is weg');

-- Interesses: geen vaste lijst meer, wel grenzen.
select pg_temp.verwacht(privaat.interesses_geldig(array['Werken aan je eigen project']), 'interesse met nieuwe titel geldig');
select pg_temp.verwacht(not privaat.interesses_geldig(array['a','b','c','d','e','f','g']), 'meer dan 6 interesses ongeldig');
select pg_temp.verwacht(not privaat.interesses_geldig(array[repeat('a', 41)]), 'interesse > 40 tekens ongeldig');
select pg_temp.verwacht(
  (select file_size_limit = 1048576 and allowed_mime_types = array['image/webp','image/jpeg'] and public
     from storage.buckets where id = 'lesfotos'),
  'bucket: publiek, max 1 MB, alleen WebP/JPEG');

rollback;

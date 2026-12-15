-- Postvak in het beheer (migratie 20261208000100). Alleen lokaal; alles in één transactie die wordt teruggedraaid.
-- Draaien: docker exec -i supabase_db_naaldenraad-a psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/mail_postvak.sql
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
create or replace function pg_temp.bericht(mid text, richting text, van text, aan text, ond text, tekst text,
  irt text default null, refs jsonb default '[]', datum timestamptz default now()) returns jsonb language sql as $$
  select jsonb_build_object('message_id', mid, 'richting', richting, 'van', van, 'aan', aan, 'onderwerp', ond,
    'tekst', tekst, 'in_reply_to', irt, 'references', refs, 'datum', datum, 'heeft_bijlage', false);
$$;

-- Startsituatie: een klant, een ouder met account, een inschrijver en een beheerder.
delete from public.mail_gesprekken;
delete from privaat.mail_stand;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-00000000aa11', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mail.ouder@example.com', now(), '{"voornaam":"Olga","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('a0000000-0000-4000-8000-00000000aa12', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mail.klant@example.com', now(), '{"voornaam":"Karel","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('a0000000-0000-4000-8000-00000000aa13', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mail.schrijver@example.com', now(), '{"voornaam":"Ina","achternaam":"Proef","telefoon":"06 1234 5678","privacy_versie":"test"}'),
  ('d0000000-0000-4000-8000-00000000dd44', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'mail.beheer@example.com', now(), '{}');
insert into public.beheerders (email) values ('mail.beheer@example.com');
insert into public.klanten (voornaam, email) values ('Karel', 'mail.klant@example.com'), ('Oud', 'mail.zonder@example.com');
insert into public.aanmeldingen (voornaam, email, interesses, toestemming_versie) values ('Ina', 'mail.inschrijver@example.com', '{}', 'test');

-- ---------------------------------------------------------------------------------------------
-- 1. Ophalen: alleen bekende adressen, gesprekken via kopregels en onderwerp
-- ---------------------------------------------------------------------------------------------
select pg_temp.verwacht(
  public.mail_verwerk('INBOX', 7, 3, jsonb_build_array(
    pg_temp.bericht('<m1@x>', 'in', 'Mail.Klant@example.com', 'info@naaldenraad.test', 'Vraag over de les', 'Hoi Judith, kan ik ruilen?', datum => now() - interval '2 days'),
    pg_temp.bericht('<m2@x>', 'in', 'leverancier@example.com', 'info@naaldenraad.test', 'Factuur stof', 'Bijgaand de factuur'),
    pg_temp.bericht('<m3@x>', 'in', 'mail.ouder@example.com', 'info@naaldenraad.test', 'Kids Studio', 'Mijn dochter is ziek'))
  ) = '{"opgeslagen": 2, "overgeslagen": 1, "dubbel": 0}'::jsonb,
  'twee bekende afzenders opgeslagen, de leverancier overgeslagen');
select pg_temp.verwacht((select count(*) from public.mail_berichten where van = 'leverancier@example.com') = 0, 'van een onbekend adres staat niets in de database');
-- Alleen mensen met een account (migratie 20261216000100): een klant of aanmelder zonder account telt niet.
select pg_temp.verwacht(not privaat.mail_bekend('mail.zonder@example.com'), 'een klant zonder account komt niet in het beheer');
select pg_temp.verwacht(not privaat.mail_bekend('mail.inschrijver@example.com'), 'een aanmelder zonder account komt niet in het beheer');
select pg_temp.verwacht(not privaat.mail_bekend('mail.beheer@example.com'), 'een beheerder zonder profiel telt niet als klant');
select pg_temp.verwacht(privaat.mail_bekend(' Mail.Ouder@example.com '), 'een account telt, ook met hoofdletters');
select pg_temp.verwacht((select email from public.mail_gesprekken where onderwerp = 'Vraag over de les') = 'mail.klant@example.com', 'adres in kleine letters');
select pg_temp.verwacht((select laatste_uid from privaat.mail_stand where map = 'INBOX') = 3, 'stand van de map bijgewerkt');

-- Een antwoord via In-Reply-To en een bericht met alleen hetzelfde onderwerp komen in hetzelfde gesprek.
select public.mail_verwerk('Sent', 9, 1, jsonb_build_array(
  pg_temp.bericht('<u1@x>', 'uit', 'info@naaldenraad.test', 'mail.klant@example.com', 'Re: Vraag over de les', 'Ja hoor', irt => '<m1@x>', datum => now() - interval '1 day')));
select public.mail_verwerk('INBOX', 7, 5, jsonb_build_array(
  pg_temp.bericht('<m4@x>', 'in', 'mail.klant@example.com', 'info@naaldenraad.test', 'Antw: Vraag over de les', 'Dank je!'),
  pg_temp.bericht('<m1@x>', 'in', 'mail.klant@example.com', 'info@naaldenraad.test', 'Vraag over de les', 'Hoi Judith, kan ik ruilen?')));
select pg_temp.verwacht((select count(*) from public.mail_gesprekken where email = 'mail.klant@example.com') = 1, 'drie berichten, één gesprek');
select pg_temp.verwacht((select count(*) from public.mail_berichten where message_id = '<m1@x>') = 1, 'een bericht komt nooit dubbel binnen');
select pg_temp.verwacht((select ongelezen from public.mail_gesprekken where email = 'mail.klant@example.com') = 2, 'twee ongelezen inkomende berichten');
select pg_temp.verwacht((select laatste_uid from privaat.mail_stand where map = 'INBOX') = 5, 'stand loopt op');
select public.mail_verwerk('INBOX', 7, 2, '[]');
select pg_temp.verwacht((select laatste_uid from privaat.mail_stand where map = 'INBOX') = 5, 'stand loopt niet terug');
select public.mail_verwerk('INBOX', 8, 1, '[]');
select pg_temp.verwacht((select uidvalidity = 8 and laatste_uid = 1 from privaat.mail_stand where map = 'INBOX'), 'nieuwe uidvalidity zet de stand opnieuw');
select pg_temp.verwacht((select count(*) from privaat.mail_log where soort = 'ophalen') >= 3, 'ophalen staat in het log, alleen met aantallen');

-- ---------------------------------------------------------------------------------------------
-- 2. Afscherming
-- ---------------------------------------------------------------------------------------------
select pg_temp.als('a0000000-0000-4000-8000-00000000aa11');
select pg_temp.verwacht((select count(*) from public.mail_gesprekken) = 0, 'een ouder leest geen gesprekken, ook niet het eigen');
select pg_temp.verwacht((select count(*) from public.mail_berichten) = 0, 'een ouder leest geen mail');
select pg_temp.faalt($$select public.mail_verwerk('INBOX', 1, 1, '[]')$$, '42501', 'een ouder zet geen mail neer');
select pg_temp.faalt($$select public.beheer_mail_klaarzetten((select id from public.mail_gesprekken limit 1), 'hoi')$$, 'geen_beheerder', 'een ouder verstuurt niets');
select pg_temp.faalt($$insert into public.mail_gesprekken (email) values ('x@example.com')$$, '42501', 'een ouder maakt geen gesprek');
reset role;
select pg_temp.anoniem();
select pg_temp.faalt('select count(*) from public.mail_berichten', '42501', 'een bezoeker leest de mail niet');
select pg_temp.faalt($$select public.mail_stand('INBOX')$$, '42501', 'een bezoeker leest de stand niet');
reset role;

-- ---------------------------------------------------------------------------------------------
-- 3. Beheer: lezen, markeren, antwoord klaarzetten en de verzendrem
-- ---------------------------------------------------------------------------------------------
create temp table t (naam text primary key, id uuid);
insert into t select 'klant', id from public.mail_gesprekken where email = 'mail.klant@example.com';
grant all on t to authenticated;
select pg_temp.als('d0000000-0000-4000-8000-00000000dd44');
select pg_temp.verwacht((select count(*) from public.mail_gesprekken) = 2, 'de beheerder leest de gesprekken');
select public.beheer_mail_markeer((select id from t where naam = 'klant'), p_gelezen => true);
select pg_temp.verwacht((select ongelezen from public.mail_gesprekken where id = (select id from t where naam = 'klant')) = 0, 'gelezen zet de teller op nul');
select public.beheer_mail_markeer((select id from t where naam = 'klant'), p_afgehandeld => true);
select pg_temp.verwacht((select afgehandeld from public.mail_gesprekken where id = (select id from t where naam = 'klant')), 'afgehandeld');
select pg_temp.verwacht(
  (select k->>'aan' = 'mail.klant@example.com' and k->>'onderwerp' = 'Re: Vraag over de les' and k->>'in_reply_to' = '<m4@x>'
          and k->>'references' like '%<m1@x>%'
   from public.beheer_mail_klaarzetten((select id from t where naam = 'klant'), 'Graag gedaan') k),
  'antwoord klaargezet: ontvanger en kopregels komen uit het gesprek');
select pg_temp.faalt($$select public.beheer_mail_klaarzetten((select id from t where naam = 'klant'), '   ')$$, 'mail_tekst', 'een leeg antwoord gaat niet');
select pg_temp.faalt($$update public.mail_berichten set tekst = 'x'$$, '42501', 'ook de beheerder wijzigt geen mail rechtstreeks');
reset role;

-- Een nieuw inkomend bericht zet een afgehandeld gesprek weer open.
select public.mail_verwerk('INBOX', 8, 2, jsonb_build_array(
  pg_temp.bericht('<m5@x>', 'in', 'mail.klant@example.com', 'info@naaldenraad.test', 'Re: Vraag over de les', 'Nog een vraag', irt => '<u1@x>')));
select pg_temp.verwacht((select not afgehandeld and ongelezen = 1 from public.mail_gesprekken where id = (select id from t where naam = 'klant')), 'nieuw bericht opent het gesprek weer');

-- Verzendrem: na acht verstuurde mails in vijf minuten stopt het.
select public.mail_verwerk(null, null, null, (select jsonb_agg(pg_temp.bericht('<r' || i || '@x>', 'uit', 'info@naaldenraad.test', 'mail.schrijver@example.com', 'Rem', 'tekst')) from generate_series(1, 8) i));
select pg_temp.als('d0000000-0000-4000-8000-00000000dd44');
select pg_temp.faalt($$select public.beheer_mail_klaarzetten((select id from t where naam = 'klant'), 'nog een')$$, 'mail_rem', 'verzendrem na acht mails in vijf minuten');
reset role;

-- ---------------------------------------------------------------------------------------------
-- 4. Opruimen
-- ---------------------------------------------------------------------------------------------
update public.mail_gesprekken set laatste_op = now() - interval '13 months' where email = 'mail.ouder@example.com';
select pg_temp.verwacht(privaat.mail_opruimen() = 1, 'een gesprek van meer dan twaalf maanden oud wordt gewist');
select pg_temp.verwacht((select count(*) from public.mail_berichten where van = 'mail.ouder@example.com') = 0, 'de berichten gaan mee');
select pg_temp.verwacht((select count(*) from cron.job where jobname = 'naaldenraad-mail-opruimen') = 1, 'de opruimtaak staat dagelijks gepland');

rollback;

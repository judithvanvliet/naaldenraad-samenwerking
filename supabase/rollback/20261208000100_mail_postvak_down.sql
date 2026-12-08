-- Terugdraaien van 20261208000100_mail_postvak. Wist alle gesprekken in het beheer; de mailbox zelf blijft.
begin;
select cron.unschedule('naaldenraad-mail-opruimen');
drop function if exists privaat.mail_opruimen(interval);
drop function if exists public.beheer_mail_klaarzetten(uuid, text);
drop function if exists public.beheer_mail_markeer(uuid, boolean, boolean);
drop function if exists public.mail_verwerk(text, bigint, bigint, jsonb);
drop function if exists public.mail_stand(text);
drop function if exists privaat.mail_kaal_onderwerp(text);
drop function if exists privaat.mail_bekend(text);
drop table if exists privaat.mail_log;
drop table if exists privaat.mail_stand;
drop table if exists public.mail_berichten;
drop table if exists public.mail_gesprekken;
delete from supabase_migrations.schema_migrations where version = '20261208000100';
commit;

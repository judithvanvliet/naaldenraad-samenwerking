-- Terugdraaien van migratie 20261203000100_privacy_akkoord_en_opruimen. Staat bewust buiten supabase/migrations.
-- Draai dit vóór 20261202000200_accounts_ouders_kinderen_down.sql als de accounts eraf moeten.
-- Gevolg: vastgelegde privacyakkoorden gaan verloren en er wordt niets meer automatisch opgeruimd,
-- dus de bewaartermijn in de privacyverklaring klopt dan niet meer.
begin;

select cron.unschedule('naaldenraad-opruimen') where exists (select 1 from cron.job where jobname = 'naaldenraad-opruimen');
drop function if exists privaat.opruimen(interval, interval);
drop table if exists privaat.opruimlog;

-- Registratietrigger terug naar de versie van 20261202000200 (zonder privacyversie).
create or replace function privaat.profiel_bij_registratie()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m ? 'voornaam' then
    insert into public.profielen (id, voornaam, achternaam, telefoon)
      values (new.id, btrim(m ->> 'voornaam'), btrim(m ->> 'achternaam'), btrim(m ->> 'telefoon'));
  end if;
  return new;
end $$;

alter table public.profielen drop column if exists privacy_versie, drop column if exists privacy_gelezen_op;

-- pg_cron blijft geïnstalleerd: uitzetten kan andere taken raken.

delete from supabase_migrations.schema_migrations where version = '20261203000100';
commit;

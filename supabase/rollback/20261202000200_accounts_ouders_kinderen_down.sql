-- Terugdraaien van migratie 20261202000200_accounts_ouders_kinderen. Staat bewust buiten supabase/migrations.
-- Alleen gebruiken als mijlpaal A van productie af moet. Verwijdert alle profielen en kindergegevens (boeken en klanten blijven staan):
-- maak eerst een export (scripts/backup/export.sh).
-- Is 20261203000100 (privacyakkoord en opruimtaak) al toegepast? Draai dan eerst 20261203000100_privacy_akkoord_en_opruimen_down.sql.
-- Eerst de triggers op auth.users, anders faalt daarna elke registratie en elke login (ook die van de beheerder).
begin;

drop trigger if exists profiel_bij_registratie on auth.users;
drop trigger if exists laatste_inlog_bijwerken on auth.users;

drop table if exists public.kinderen, public.profielen cascade;

drop function if exists privaat.kinderen_max();
drop function if exists privaat.profiel_bij_registratie();
drop function if exists privaat.laatste_inlog_bijwerken();

-- Beheerderscontrole terug naar de versie van 20261111000100.
create or replace function privaat.is_beheerder()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.beheerders b
    where b.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

delete from supabase_migrations.schema_migrations where version = '20261202000200';
commit;

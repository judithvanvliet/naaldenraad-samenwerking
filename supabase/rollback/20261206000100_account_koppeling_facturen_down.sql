-- Terugdraaien van 20261206000100_account_koppeling_facturen.
-- Stopt als er al facturen zijn uitgegeven: die mogen niet weg (fiscale bewaarplicht). Maak dan eerst een export.
begin;
do $$
begin
  if exists (select 1 from public.facturen) then
    raise exception 'Er bestaan facturen. Terugdraaien zou ze verwijderen; exporteer ze eerst en haal deze controle dan bewust weg.';
  end if;
end $$;

drop function if exists public.mijn_facturen();
drop function if exists public.mijn_account_overzicht();
drop function if exists public.koppel_account(uuid);
drop function if exists privaat.klant_bij_account();
drop function if exists privaat.account_email();
drop table if exists privaat.account_koppelingen;
drop trigger if exists factuur_bij_betaling on public.betalingen;
drop function if exists privaat.factuur_bij_betaling();
drop function if exists privaat.factuur_alsnog(uuid);
drop function if exists privaat.maak_factuur(uuid);
drop table if exists privaat.factuurfouten;
drop table if exists public.facturen;
drop function if exists privaat.factuur_vast();
drop table if exists privaat.factuurteller;
drop table if exists public.bedrijfsgegevens;

delete from supabase_migrations.schema_migrations where version = '20261206000100';
commit;

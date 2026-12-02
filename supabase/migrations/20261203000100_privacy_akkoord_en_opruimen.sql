-- Mijlpaal A, poortpunten P4 en 1-K (livegang-poort 1 december):
--  1. Het vinkje "privacyverklaring gelezen" bij registreren wordt vastgelegd: welke versie en wanneer.
--     Zonder die versie in de registratiegegevens komt er geen ouderaccount.
--  2. Een dagelijkse opruimtaak, zodat de privacyverklaring een bewaartermijn mag beloven:
--     * accounts die na 7 dagen nog niet bevestigd zijn (wie andermans adres invult, laat anders gegevens achter);
--     * ouderaccounts zonder inlog en zonder les in de bewaartermijn (standaard 2 jaar, keuze John nog open).
--     Beheerders en accounts zonder ouderprofiel (aangemaakt via het dashboard) blijven altijd staan.
--     Verwijderen gaat via auth.users; profiel, kinderen en boekingen gaan mee via on delete cascade.

-- ---------------------------------------------------------------------------------------------
-- 1. Akkoord op de privacyverklaring vastleggen
-- ---------------------------------------------------------------------------------------------
alter table public.profielen
  add column privacy_versie text check (privacy_versie is null or char_length(privacy_versie) between 1 and 40),
  add column privacy_gelezen_op timestamptz;
-- Bestaande (lokale proef)profielen van vóór deze migratie: herkenbaar gemarkeerd. Op productie bestaan er nog geen.
update public.profielen set privacy_versie = 'onbekend', privacy_gelezen_op = aangemaakt_op where privacy_versie is null;
alter table public.profielen
  alter column privacy_versie set not null,
  alter column privacy_gelezen_op set not null,
  alter column privacy_gelezen_op set default now();
comment on column public.profielen.privacy_versie is
  'Versie (datum) van de privacyverklaring die de ouder bij registreren heeft aangevinkt als gelezen.';
-- Ouders mogen deze kolommen niet zelf wijzigen: de update-grant uit 20261202000100 noemt ze niet, en dat blijft zo.

create or replace function privaat.profiel_bij_registratie()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if m ? 'voornaam' then
    if nullif(btrim(m ->> 'privacy_versie'), '') is null then
      raise exception 'Geef aan dat je de privacyverklaring hebt gelezen.' using errcode = '23514';
    end if;
    insert into public.profielen (id, voornaam, achternaam, telefoon, privacy_versie, privacy_gelezen_op)
      values (new.id, btrim(m ->> 'voornaam'), btrim(m ->> 'achternaam'), btrim(m ->> 'telefoon'),
              btrim(m ->> 'privacy_versie'), now());
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------------------------
-- 2. Opruimen
-- ---------------------------------------------------------------------------------------------
-- Alleen aantallen, geen persoonsgegevens: zo is achteraf te zien dat de taak draait.
create table privaat.opruimlog (
  id bigint generated always as identity primary key,
  gedraaid_op timestamptz not null default now(),
  onbevestigd integer not null,
  inactief integer not null
);
alter table privaat.opruimlog enable row level security;
revoke all on table privaat.opruimlog from public, anon, authenticated;

create or replace function privaat.opruimen(
  p_onbevestigd interval default interval '7 days',
  p_inactief interval default interval '2 years'
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n_onbevestigd integer; n_inactief integer;
begin
  -- Onbevestigd: nooit bevestigd en ouder dan de termijn. Beheerdersadressen slaan we over.
  delete from auth.users u
    where u.email_confirmed_at is null
      and u.created_at < now() - p_onbevestigd
      and not exists (select 1 from public.beheerders b where b.email = lower(u.email));
  get diagnostics n_onbevestigd = row_count;

  -- Inactief: ouderaccount zonder inlog, registratie of les (geboekt of gevolgd) binnen de termijn.
  delete from auth.users u
    using public.profielen p
    where p.id = u.id
      and not exists (select 1 from public.beheerders b where b.email = lower(u.email))
      and greatest(p.aangemaakt_op, coalesce(p.laatste_inlog, p.aangemaakt_op), coalesce(u.last_sign_in_at, p.aangemaakt_op))
          < now() - p_inactief
      and not exists (
        select 1 from public.boekingen bo join public.lesmomenten lm on lm.id = bo.lesmoment_id
        where bo.ouder_id = p.id
          and (bo.aangemaakt_op >= now() - p_inactief or lm.begint_op >= now() - p_inactief));
  get diagnostics n_inactief = row_count;

  insert into privaat.opruimlog (onbevestigd, inactief) values (n_onbevestigd, n_inactief);
  return jsonb_build_object('onbevestigd', n_onbevestigd, 'inactief', n_inactief);
end $$;
revoke execute on function privaat.opruimen(interval, interval) from public, anon, authenticated;
comment on function privaat.opruimen(interval, interval) is
  'Dagelijks via pg_cron. Termijnen moeten gelijk zijn aan wat de privacyverklaring belooft.';

-- Dagelijks om 03:17 (UTC). Geen netwerk, geen modelaanroepen: één SQL-opdracht in de database zelf.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
select cron.schedule('naaldenraad-opruimen', '17 3 * * *', $$select privaat.opruimen()$$);

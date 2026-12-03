-- Ouderaccounts met kinderen (oorspronkelijk mijlpaal A, 1 december).
-- Besluit John 3 december: het datamodel van boeken en betalen (migraties 2026-11-26 t/m 2026-12-02) is de basis.
-- Uit mijlpaal A blijft hier alleen de accountlaag over: profielen, kinderen, de triggers op auth.users en de
-- strengere beheerderscontrole. De eigen tabellen voor lessoorten, lesmomenten en boekingen, public.boek(),
-- public.aanbod() en de lege tabellen voor mijlpaal B zijn vervallen; boeken loopt via de functies uit
-- 20261126000100_boeken.sql. Accounts en klanten (boeken) zijn nog niet aan elkaar gekoppeld.
-- Uitgangspunten:
--  * Een ouder ziet en wijzigt alleen het eigen profiel en de eigen kinderen.
--  * Beheerders (privaat.is_beheerder) lezen alles.
--  * Kinderen: alleen de voornaam. NAW, telefoon en e-mail horen bij de ouder.

-- ---------------------------------------------------------------------------------------------
-- Ouderaccount
-- ---------------------------------------------------------------------------------------------
create table public.profielen (
  id uuid primary key references auth.users (id) on delete cascade,
  voornaam text not null check (voornaam = btrim(voornaam) and char_length(voornaam) between 1 and 60),
  achternaam text not null check (achternaam = btrim(achternaam) and char_length(achternaam) between 1 and 80),
  telefoon text not null check (telefoon ~ '^\+?[0-9][0-9 ()-]{8,18}[0-9]$'),
  straat_huisnummer text check (straat_huisnummer is null or char_length(btrim(straat_huisnummer)) between 1 and 120),
  postcode text check (postcode is null or postcode ~ '^[0-9]{4} ?[A-Za-z]{2}$'),
  woonplaats text check (woonplaats is null or char_length(btrim(woonplaats)) between 1 and 80),
  laatste_inlog timestamptz,
  aangemaakt_op timestamptz not null default now()
);
comment on table public.profielen is
  'Ouderaccount (NAW, telefoon). Eén per auth-gebruiker. Adres is optioneel tot er gefactureerd wordt (mijlpaal B).';

create table public.kinderen (
  id uuid primary key default gen_random_uuid(),
  ouder_id uuid not null references public.profielen (id) on delete cascade default auth.uid(),
  voornaam text not null check (voornaam = btrim(voornaam) and char_length(voornaam) between 1 and 40),
  aangemaakt_op timestamptz not null default now()
);
create index kinderen_ouder on public.kinderen (ouder_id);
comment on table public.kinderen is 'Deelnemer onder een ouderaccount. Bewust alleen de voornaam.';

-- Max 8 kinderen per ouder: grens in de database, niet alleen in het scherm.
create or replace function privaat.kinderen_max()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.kinderen where ouder_id = new.ouder_id) >= 8 then
    raise exception 'Je kunt maximaal 8 kinderen toevoegen.' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger kinderen_max before insert on public.kinderen for each row execute function privaat.kinderen_max();

-- Bij registreren maakt de site het profiel aan uit de metadata (voornaam, achternaam, telefoon).
-- Accounts zonder die metadata (beheerders via het dashboard) krijgen geen profiel.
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
create trigger profiel_bij_registratie after insert on auth.users
  for each row execute function privaat.profiel_bij_registratie();

create or replace function privaat.laatste_inlog_bijwerken()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profielen set laatste_inlog = new.last_sign_in_at where id = new.id;
  return new;
end $$;
create trigger laatste_inlog_bijwerken after update of last_sign_in_at on auth.users
  for each row when (new.last_sign_in_at is distinct from old.last_sign_in_at)
  execute function privaat.laatste_inlog_bijwerken();

-- ---------------------------------------------------------------------------------------------
-- Rechten en RLS
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profielen', 'kinderen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy "Beheerders lezen %s" on public.%I for select to authenticated using ((select privaat.is_beheerder()))', t, t);
  end loop;
end $$;

-- Profiel: eigen rij lezen en de eigen gegevens wijzigen (niet laatste_inlog of id).
create policy "Ouder leest eigen profiel" on public.profielen for select to authenticated
  using (id = (select auth.uid()));
grant update (voornaam, achternaam, telefoon, straat_huisnummer, postcode, woonplaats) on public.profielen to authenticated;
create policy "Ouder wijzigt eigen profiel" on public.profielen for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Kinderen: eigen kinderen lezen, toevoegen, hernoemen en verwijderen.
grant insert (id, ouder_id, voornaam), update (voornaam), delete on public.kinderen to authenticated;
create policy "Ouder leest eigen kinderen" on public.kinderen for select to authenticated
  using (ouder_id = (select auth.uid()));
create policy "Ouder voegt eigen kind toe" on public.kinderen for insert to authenticated
  with check (ouder_id = (select auth.uid()));
create policy "Ouder wijzigt eigen kind" on public.kinderen for update to authenticated
  using (ouder_id = (select auth.uid())) with check (ouder_id = (select auth.uid()));
create policy "Ouder verwijdert eigen kind" on public.kinderen for delete to authenticated
  using (ouder_id = (select auth.uid()));

revoke execute on function privaat.kinderen_max(), privaat.profiel_bij_registratie(), privaat.laatste_inlog_bijwerken()
  from public;

-- ---------------------------------------------------------------------------------------------
-- Beheerder alleen met een bevestigd account (tegenlezing 1 december). Nu iedereen kan registreren,
-- mag de e-mailclaim in de JWT niet alleen beslissen: het adres moet bij een bevestigd account horen.
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.is_beheerder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    join public.beheerders b on b.email = lower(u.email)
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
  );
$$;

-- Release 1 Naald&Raad: nieuwsbriefaanmeldingen en allowlist voor beheer.
-- Uitgangspunten (opdracht §6):
--  * RLS aan op alle tabellen.
--  * anon: geen select, insert, update of delete.
--  * Lezen en verwijderen alleen als auth.jwt()->>'email' in beheerders staat (niet "elke ingelogde gebruiker").
--  * Insert/update uitsluitend via de Edge Function met de service-rol (die RLS omzeilt).
--  * Geen IP-adressen.

-- Private schema: niet via de Data API bereikbaar, dus de hulpfunctie is niet als RPC aan te roepen.
create schema if not exists privaat;
revoke all on schema privaat from public;

-- Allowlist van beheerders (alleen e-mailadres, altijd in kleine letters).
create table public.beheerders (
  email text primary key check (email = lower(email) and char_length(email) <= 254),
  toegevoegd_op timestamptz not null default now()
);
comment on table public.beheerders is 'Allowlist voor /beheer. Alleen beheerbaar via SQL/dashboard (service-rol).';

alter table public.beheerders enable row level security;
-- Bewust geen policies: niemand behalve de service-rol leest of wijzigt deze tabel.
revoke all on table public.beheerders from anon, authenticated;

-- Aanmeldingen voor de nieuwsbrief (enkele opt-in).
create table public.aanmeldingen (
  id uuid primary key default gen_random_uuid(),
  voornaam text not null check (char_length(voornaam) between 1 and 60),
  email text not null unique
    check (email = lower(email) and char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  interesses text[] not null default '{}'
    check (interesses <@ array['De basis', 'Eigen project', 'Upcycling', 'Kids Studio']::text[]),
  toestemming_versie text not null check (char_length(toestemming_versie) <= 40),
  aangemeld_op timestamptz not null default now(),
  bijgewerkt_op timestamptz not null default now()
);
comment on table public.aanmeldingen is 'Nieuwsbriefaanmeldingen. Geen IP-adressen. Bewaren tot afmelding, uiterlijk 2 jaar na laatste contact.';

alter table public.aanmeldingen enable row level security;
revoke all on table public.aanmeldingen from anon, authenticated;
grant select, delete on table public.aanmeldingen to authenticated;

-- Is de ingelogde gebruiker een beheerder? security definer zodat de allowlist zelf dicht kan blijven.
create or replace function privaat.is_beheerder()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.beheerders b
    where b.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function privaat.is_beheerder() from public, anon;
grant usage on schema privaat to authenticated;
grant execute on function privaat.is_beheerder() to authenticated;

create policy "Beheerders lezen aanmeldingen"
  on public.aanmeldingen
  for select
  to authenticated
  using ((select privaat.is_beheerder()));

create policy "Beheerders verwijderen aanmeldingen"
  on public.aanmeldingen
  for delete
  to authenticated
  using ((select privaat.is_beheerder()));

-- Lichte ping tegen de database voor de wekelijkse GitHub Action (voorkomt pauzeren op het free plan).
-- Raakt geen tabellen en geeft geen gegevens prijs. De parameter apikey wordt genegeerd; die is er alleen
-- zodat een uptime-monitor GET /rest/v1/rpc/ping?apikey=<anon-key> kan aanroepen.
create or replace function public.ping(apikey text default null)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;
revoke all on function public.ping(text) from public;
grant execute on function public.ping(text) to anon, authenticated;

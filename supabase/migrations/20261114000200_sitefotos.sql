-- Release 3 Naald&Raad: de fotostrook onder "Wat je kunt verwachten" is beheerbaar in /beheer.
-- Uitgangspunten (wens John 2026-11-14):
--  * Judith voegt foto's toe, vervangt, verbergt, verwijdert en zet ze op volgorde.
--  * De site kiest zelf de opmaak: 1 foto breed, 2 of 3 naast elkaar, 4 of meer als carrousel.
--  * Zelfde regels als bij de lesblokken: alleen beheerders schrijven, alt-tekst en toestemming verplicht, max 12.
--  * Foto's staan in dezelfde bucket als de lesblokfoto's (lesfotos: WebP/JPEG tot 1 MB, publiek leesbaar).

create table public.sitefotos (
  id uuid primary key default gen_random_uuid(),
  foto_pad text not null check (foto_pad ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'),
  foto_alt text not null check (foto_alt = btrim(foto_alt) and char_length(foto_alt) between 1 and 150),
  foto_toestemming_op timestamptz not null,
  zichtbaar boolean not null default true,
  volgorde integer not null check (volgorde between 1 and 1000),
  bijgewerkt_op timestamptz not null default now(),
  constraint sitefotos_pad_uniek unique (foto_pad),
  constraint sitefotos_volgorde_uniek unique (volgorde) deferrable initially deferred
);
comment on table public.sitefotos is 'Fotostrook onder de lesblokken, beheerd door Judith in /beheer. Max 12.';
comment on column public.sitefotos.foto_toestemming_op is
  'Moment waarop de beheerder bevestigde: geen herkenbare personen, of schriftelijke toestemming (bij kinderen <16 van de ouders).';

create or replace function privaat.sitefotos_max()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table public.sitefotos in share row exclusive mode;
  if (select count(*) from public.sitefotos) >= 12 then
    raise exception 'maximaal 12 fotos' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger sitefotos_max before insert on public.sitefotos
  for each row execute function privaat.sitefotos_max();

create trigger sitefotos_bijgewerkt before update on public.sitefotos
  for each row execute function privaat.zet_bijgewerkt_op();

revoke execute on function privaat.sitefotos_max() from public;

alter table public.sitefotos enable row level security;
revoke all on table public.sitefotos from anon, authenticated;
grant select (id, foto_pad, foto_alt, zichtbaar, volgorde) on table public.sitefotos to anon;
grant select, insert, update, delete on table public.sitefotos to authenticated;

create policy "Iedereen leest zichtbare sitefotos"
  on public.sitefotos for select to anon
  using (zichtbaar);

create policy "Ingelogd: zichtbare fotos, beheerders alles"
  on public.sitefotos for select to authenticated
  using (zichtbaar or (select privaat.is_beheerder()));

create policy "Beheerders voegen sitefotos toe"
  on public.sitefotos for insert to authenticated
  with check ((select privaat.is_beheerder()));

create policy "Beheerders wijzigen sitefotos"
  on public.sitefotos for update to authenticated
  using ((select privaat.is_beheerder()))
  with check ((select privaat.is_beheerder()));

create policy "Beheerders verwijderen sitefotos"
  on public.sitefotos for delete to authenticated
  using ((select privaat.is_beheerder()));

create or replace function public.wissel_sitefotos(a uuid, b uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  va integer;
  vb integer;
begin
  select volgorde into va from public.sitefotos where id = a;
  select volgorde into vb from public.sitefotos where id = b;
  if va is null or vb is null then
    raise exception 'foto niet gevonden' using errcode = 'no_data_found';
  end if;
  update public.sitefotos set volgorde = vb where id = a;
  update public.sitefotos set volgorde = va where id = b;
end;
$$;
revoke all on function public.wissel_sitefotos(uuid, uuid) from public, anon;
grant execute on function public.wissel_sitefotos(uuid, uuid) to authenticated;

-- Startinhoud: de twee foto's die nu op de site staan (aangeleverd door Judith, geen herkenbare personen).
-- De bestanden zelf moeten vóór deze migratie in de bucket staan: scripts/startfotos.sh.
insert into public.sitefotos (foto_pad, foto_alt, foto_toestemming_op, volgorde) values
  ('5f0d7a10-0000-4000-8000-000000000001.webp', 'Blauwe stof onder de naaivoet van een naaimachine', now(), 1),
  ('5f0d7a10-0000-4000-8000-000000000002.webp', 'Een klosje garen voor een stapel stoffen, met spelden, een tornmesje en een meetlint', now(), 2);

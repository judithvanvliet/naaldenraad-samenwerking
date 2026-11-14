-- Release 2 Naald&Raad: lesblokken die Judith zelf beheert in /beheer, met foto's in een publieke bucket.
-- Uitgangspunten (opdracht 2026-11-14):
--  * Iedereen leest alleen zichtbare blokken; alleen beheerders (privaat.is_beheerder) schrijven.
--  * Grenzen in de database, niet alleen in de UI: max 6 blokken, lengtes, foto alleen met alt-tekst en toestemming.
--  * Interesse-vinkjes volgen de blokken: de vaste lijst op aanmeldingen.interesses vervalt;
--    de Edge Function "aanmelden" toetst tegen de titels van de zichtbare blokken.
--  * Bucket weigert alles behalve WebP/JPEG tot 1 MB, ongeacht wat de browser stuurt.

create table public.lesblokken (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (titel = btrim(titel) and char_length(titel) between 1 and 40),
  tekst text not null check (char_length(btrim(tekst)) between 1 and 400),
  foto_pad text check (foto_pad is null or foto_pad ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg)$'),
  foto_alt text check (foto_alt is null or (foto_alt = btrim(foto_alt) and char_length(foto_alt) between 1 and 150)),
  foto_toestemming_op timestamptz,
  zichtbaar boolean not null default true,
  volgorde integer not null check (volgorde between 1 and 1000),
  bijgewerkt_op timestamptz not null default now(),
  constraint lesblokken_titel_uniek unique (titel),
  constraint lesblokken_volgorde_uniek unique (volgorde) deferrable initially deferred,
  constraint lesblokken_foto_volledig check (
    foto_pad is null or (foto_alt is not null and foto_toestemming_op is not null)
  )
);
comment on table public.lesblokken is 'Lesblokken op de site, beheerd door Judith in /beheer. Platte tekst. Max 6.';
comment on column public.lesblokken.foto_toestemming_op is
  'Moment waarop de beheerder bevestigde: geen herkenbare personen, of schriftelijke toestemming (bij kinderen <16 van de ouders).';

-- Max 6 blokken.
create or replace function privaat.lesblokken_max()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Lock zodat twee gelijktijdige inserts niet samen boven de 6 uitkomen; definer zodat de telling niet van RLS afhangt.
  lock table public.lesblokken in share row exclusive mode;
  if (select count(*) from public.lesblokken) >= 6 then
    raise exception 'maximaal 6 lesblokken' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger lesblokken_max before insert on public.lesblokken
  for each row execute function privaat.lesblokken_max();

create or replace function privaat.zet_bijgewerkt_op()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.bijgewerkt_op := now();
  return new;
end;
$$;
create trigger lesblokken_bijgewerkt before update on public.lesblokken
  for each row execute function privaat.zet_bijgewerkt_op();

alter table public.lesblokken enable row level security;
revoke all on table public.lesblokken from anon, authenticated;
-- anon alleen de kolommen die de site nodig heeft (niet foto_toestemming_op of bijgewerkt_op).
grant select (id, titel, tekst, foto_pad, foto_alt, zichtbaar, volgorde) on table public.lesblokken to anon;
grant select, insert, update, delete on table public.lesblokken to authenticated;

create policy "Iedereen leest zichtbare lesblokken"
  on public.lesblokken for select to anon
  using (zichtbaar);

create policy "Ingelogd: zichtbare blokken, beheerders alles"
  on public.lesblokken for select to authenticated
  using (zichtbaar or (select privaat.is_beheerder()));

create policy "Beheerders voegen lesblokken toe"
  on public.lesblokken for insert to authenticated
  with check ((select privaat.is_beheerder()));

create policy "Beheerders wijzigen lesblokken"
  on public.lesblokken for update to authenticated
  using ((select privaat.is_beheerder()))
  with check ((select privaat.is_beheerder()));

create policy "Beheerders verwijderen lesblokken"
  on public.lesblokken for delete to authenticated
  using ((select privaat.is_beheerder()));

-- Twee blokken van plaats wisselen in één transactie (de unieke volgorde wordt pas aan het eind gecontroleerd).
-- security invoker: de RLS-policies hierboven bepalen of het mag.
create or replace function public.wissel_lesblokken(a uuid, b uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  va integer;
  vb integer;
begin
  select volgorde into va from public.lesblokken where id = a;
  select volgorde into vb from public.lesblokken where id = b;
  if va is null or vb is null then
    raise exception 'lesblok niet gevonden' using errcode = 'no_data_found';
  end if;
  update public.lesblokken set volgorde = vb where id = a;
  update public.lesblokken set volgorde = va where id = b;
end;
$$;
revoke all on function public.wissel_lesblokken(uuid, uuid) from public, anon;
grant execute on function public.wissel_lesblokken(uuid, uuid) to authenticated;

-- Startinhoud: de vier blokken zoals ze op 14-11-2026 op de site staan.
insert into public.lesblokken (titel, tekst, volgorde) values
  ('De basis', 'Nog nooit achter een naaimachine gezeten? Stap voor stap leer je de machine kennen en maak je je eerste eigen stuk.', 1),
  ('Werken aan je eigen project', 'Neem je eigen stof, patroon of upcycle-item mee. Ik help je met de stappen die jij lastig vindt, en met de pasvorm.', 2),
  ('Upcycling', 'Van oud naar nieuw: geef die oude jeans of dat geliefde kledingstuk een tweede leven.', 3),
  ('Kids Studio', 'Op woensdagmiddag leren creatieve kinderen vanaf 8 jaar naaien. We maken toegankelijke projecten, zoals een etui of een scrunchie.', 4);

-- Interesses: geen vaste lijst meer, wel grenzen. Bestaande aanmeldingen houden hun waarden.
create or replace function privaat.interesses_geldig(i text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(cardinality(i), 0) <= 6
     and not exists (select 1 from unnest(i) as x where x is null or char_length(x) not between 1 and 40);
$$;
revoke execute on function privaat.lesblokken_max(), privaat.zet_bijgewerkt_op(), privaat.interesses_geldig(text[]) from public;
grant execute on function privaat.interesses_geldig(text[]) to authenticated, service_role;

-- Alle bestaande check-constraints op interesses weghalen, ongeacht hun naam, en hard falen als er een blijft staan.
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.aanmeldingen'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%interesses%'
  loop
    execute format('alter table public.aanmeldingen drop constraint %I', c.conname);
  end loop;
  if exists (select 1 from pg_constraint con where con.conrelid = 'public.aanmeldingen'::regclass and con.contype = 'c'
             and pg_get_constraintdef(con.oid) ilike '%interesses%') then
    raise exception 'oude interesse-constraint staat er nog';
  end if;
end $$;
alter table public.aanmeldingen add constraint aanmeldingen_interesses_check check (privaat.interesses_geldig(interesses));

-- Foto's: publieke bucket (lezen via de publieke URL), schrijven alleen beheerders. Geen policy voor anon,
-- dus de inhoud van de bucket is niet op te vragen als lijst.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lesfotos', 'lesfotos', true, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Beheerders zien lesfoto's"
  on storage.objects for select to authenticated
  using (bucket_id = 'lesfotos' and (select privaat.is_beheerder()));

create policy "Beheerders uploaden lesfoto's"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'lesfotos' and (select privaat.is_beheerder()));

create policy "Beheerders wijzigen lesfoto's"
  on storage.objects for update to authenticated
  using (bucket_id = 'lesfotos' and (select privaat.is_beheerder()))
  with check (bucket_id = 'lesfotos' and (select privaat.is_beheerder()));

create policy "Beheerders verwijderen lesfoto's"
  on storage.objects for delete to authenticated
  using (bucket_id = 'lesfotos' and (select privaat.is_beheerder()));

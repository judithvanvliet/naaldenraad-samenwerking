-- Mijlpaal A Naald&Raad: ouderaccounts met kinderen, lesmomenten die Judith open- en dichtzet, en boeken met een
-- plek die 15 minuten wordt vastgehouden tot de ouder bevestigt. Gratis, nog zonder betalen.
-- Uitgangspunten (opdracht 2026-12-01, overleg 1 december):
--  * Een ouder ziet en wijzigt alleen het eigen profiel, de eigen kinderen en de eigen boekingen.
--  * Beheerders (privaat.is_beheerder) zien alles. anon ziet alleen public.aanbod(): open lesmomenten met vrije plekken.
--  * Boeken kan alleen via public.boek(); niemand schrijft rechtstreeks in boekingen.
--  * Kinderen: alleen de voornaam. NAW, telefoon en e-mail horen bij de ouder.
--  * Tijdsloten heten lesmomenten, omdat public.lesblokken al de lestypes op de homepage zijn.
--  * Mijlpaal B (strippen, cursus, inhaal) staat alleen als lege tabellen klaar, zonder logica.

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
-- Aanbod: lessoorten en lesmomenten
-- ---------------------------------------------------------------------------------------------
create table public.lessoorten (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique check (naam = btrim(naam) and char_length(naam) between 1 and 60),
  doelgroep text not null check (doelgroep in ('volwassenen', 'kinderen')),
  duur_minuten integer not null,
  max_deelnemers integer not null check (max_deelnemers between 1 and 20),
  lesblok_id uuid references public.lesblokken (id) on delete set null,
  toelichting text not null default '' check (char_length(toelichting) <= 600),
  prijs_cent integer not null default 0 check (prijs_cent between 0 and 100000),
  constraint lesduur_past_bij_doelgroep check (
    (doelgroep = 'volwassenen' and duur_minuten = 120) or (doelgroep = 'kinderen' and duur_minuten = 90))
);
comment on column public.lessoorten.lesblok_id is 'Het lestype op de homepage waaronder deze les in de agenda staat.';
comment on column public.lessoorten.prijs_cent is 'Mijlpaal B. In mijlpaal A is alles gratis en wordt dit niet gebruikt.';

create table public.lesmomenten (
  id uuid primary key default gen_random_uuid(),
  lessoort_id uuid not null references public.lessoorten (id),
  begint_op timestamptz not null,
  capaciteit integer not null check (capaciteit between 1 and 20),
  status text not null default 'dicht' check (status in ('open', 'dicht')),
  aangemaakt_op timestamptz not null default now(),
  constraint lesmoment_uniek unique (lessoort_id, begint_op),
  -- Starten op een heel of half uur, Nederlandse tijd.
  constraint start_op_heel_of_half_uur check (
    extract(minute from begint_op at time zone 'Europe/Amsterdam') in (0, 30)
    and extract(second from begint_op at time zone 'Europe/Amsterdam') = 0)
);
create index lesmomenten_begint_op on public.lesmomenten (begint_op);

-- ---------------------------------------------------------------------------------------------
-- Boekingen
-- ---------------------------------------------------------------------------------------------
create table public.boekingen (
  id uuid primary key default gen_random_uuid(),
  lesmoment_id uuid not null references public.lesmomenten (id),
  ouder_id uuid not null references public.profielen (id) on delete cascade,
  -- Bij een kinderles het kind; bij een volwassenenles leeg (de ouder zelf neemt deel).
  kind_id uuid references public.kinderen (id) on delete cascade,
  status text not null check (status in ('vastgehouden', 'bevestigd', 'afgezegd', 'vervallen')),
  vastgehouden_tot timestamptz,
  bevestigd_op timestamptz,
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op timestamptz not null default now(),
  -- Mijlpaal B: waarmee de plek is betaald. Nu altijd leeg.
  tegoed_id uuid,
  inschrijving_id uuid,
  constraint vastgehouden_heeft_termijn check (status <> 'vastgehouden' or vastgehouden_tot is not null)
);
create unique index boekingen_een_per_kind on public.boekingen (lesmoment_id, kind_id)
  where kind_id is not null and status in ('vastgehouden', 'bevestigd');
create unique index boekingen_een_per_volwassene on public.boekingen (lesmoment_id, ouder_id)
  where kind_id is null and status in ('vastgehouden', 'bevestigd');
create index boekingen_ouder on public.boekingen (ouder_id);
create index boekingen_lesmoment on public.boekingen (lesmoment_id);

-- ---------------------------------------------------------------------------------------------
-- Mijlpaal B: alleen de tabellen, geen logica en geen rechten voor bezoekers
-- ---------------------------------------------------------------------------------------------
create table public.producten (
  id uuid primary key default gen_random_uuid(),
  soort text not null check (soort in ('strippenkaart', 'cursus')),
  naam text not null unique check (char_length(naam) between 1 and 60),
  doelgroep text not null check (doelgroep in ('volwassenen', 'kinderen')),
  strippen integer check (strippen in (3, 5, 8, 12)),
  prijs_cent integer not null check (prijs_cent between 0 and 1000000),
  geldig_maanden integer not null default 12 check (geldig_maanden between 1 and 60),
  zichtbaar boolean not null default false,
  constraint strippenkaart_heeft_strippen check ((soort = 'strippenkaart') = (strippen is not null))
);

create table public.tegoeden (
  id uuid primary key default gen_random_uuid(),
  ouder_id uuid not null references public.profielen (id) on delete cascade,
  product_id uuid not null references public.producten (id),
  strippen_totaal integer not null check (strippen_totaal between 1 and 100),
  gekocht_op timestamptz,
  geldig_tot timestamptz,
  aangemaakt_op timestamptz not null default now()
);

create table public.cursusinschrijvingen (
  id uuid primary key default gen_random_uuid(),
  ouder_id uuid not null references public.profielen (id) on delete cascade,
  kind_id uuid references public.kinderen (id) on delete cascade,
  product_id uuid not null references public.producten (id),
  status text not null default 'wacht_op_betaling' check (status in ('wacht_op_betaling', 'actief', 'vervallen')),
  aangemaakt_op timestamptz not null default now()
);

create table public.inhaaltegoeden (
  id uuid primary key default gen_random_uuid(),
  inschrijving_id uuid not null references public.cursusinschrijvingen (id) on delete cascade,
  gemiste_boeking_id uuid references public.boekingen (id) on delete set null,
  ingehaald_in_boeking_id uuid references public.boekingen (id) on delete set null,
  status text not null default 'open' check (status in ('open', 'ingepland', 'vervallen')),
  aangemaakt_op timestamptz not null default now()
);

alter table public.boekingen
  add constraint boekingen_tegoed foreign key (tegoed_id) references public.tegoeden (id),
  add constraint boekingen_inschrijving foreign key (inschrijving_id) references public.cursusinschrijvingen (id);

-- ---------------------------------------------------------------------------------------------
-- Rechten en RLS
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profielen', 'kinderen', 'lessoorten', 'lesmomenten', 'boekingen',
                           'producten', 'tegoeden', 'cursusinschrijvingen', 'inhaaltegoeden'] loop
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

-- Boekingen: alleen eigen boekingen lezen. Schrijven gaat uitsluitend via public.boek().
create policy "Ouder leest eigen boekingen" on public.boekingen for select to authenticated
  using (ouder_id = (select auth.uid()));

-- Lessoorten en lesmomenten bevatten geen persoonsgegevens: ingelogd mag ze lezen, voor de eigen boekingen.
create policy "Ingelogd leest lessoorten" on public.lessoorten for select to authenticated using (true);
create policy "Ingelogd leest lesmomenten" on public.lesmomenten for select to authenticated using (true);
-- Beheerders beheren het aanbod.
do $$
declare t text;
begin
  foreach t in array array['lessoorten', 'lesmomenten'] loop
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy "Beheerders voegen toe aan %s" on public.%I for insert to authenticated with check ((select privaat.is_beheerder()))', t, t);
    execute format('create policy "Beheerders wijzigen %s" on public.%I for update to authenticated using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()))', t, t);
    execute format('create policy "Beheerders verwijderen uit %s" on public.%I for delete to authenticated using ((select privaat.is_beheerder()))', t, t);
  end loop;
end $$;

-- Mijlpaal B: ouder leest eigen tegoed en inschrijvingen (nog leeg).
create policy "Ouder leest eigen tegoed" on public.tegoeden for select to authenticated
  using (ouder_id = (select auth.uid()));
create policy "Ouder leest eigen inschrijvingen" on public.cursusinschrijvingen for select to authenticated
  using (ouder_id = (select auth.uid()));
create policy "Ouder leest eigen inhaaltegoed" on public.inhaaltegoeden for select to authenticated
  using (exists (select 1 from public.cursusinschrijvingen i where i.id = inschrijving_id and i.ouder_id = (select auth.uid())));

-- ---------------------------------------------------------------------------------------------
-- De boekmodule
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.boek_fout(code text, bericht text)
returns void language plpgsql set search_path = '' as $$
begin
  -- P0001 met een vaste code in "detail": de site vertaalt de code naar een zin voor de bezoeker.
  raise exception '%', bericht using errcode = 'P0001', detail = code;
end $$;

-- Bezette plekken: bevestigd, plus vastgehouden zolang de termijn loopt.
create or replace function privaat.bezet(p_lesmoment uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.boekingen b
  where b.lesmoment_id = p_lesmoment
    and (b.status = 'bevestigd' or (b.status = 'vastgehouden' and b.vastgehouden_tot > now()));
$$;

/**
 * Eén ingang voor alles wat een ouder met een lesmoment doet.
 *   vasthouden  lesmoment + kinderen (leeg bij een volwassenenles): alles of niets, 15 minuten vast
 *   bevestigen  lesmoment: bevestigt de eigen plekken die nog vastgehouden zijn
 *   loslaten    lesmoment: geeft de eigen vastgehouden plekken vrij
 *   afzeggen    lesmoment + kinderen (leeg = alle eigen boekingen): tot de les begint
 * Fouten komen terug als P0001 met een code in detail.
 */
create or replace function public.boek(p_actie text, p_lesmoment uuid, p_kinderen uuid[] default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_ouder uuid := auth.uid();
  m public.lesmomenten;
  s public.lessoorten;
  v_kinderen uuid[] := coalesce(p_kinderen, '{}');
  v_aantal integer;
  v_tot timestamptz := now() + interval '15 minutes';
  n integer;
begin
  if v_ouder is null then
    raise exception 'Log eerst in.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profielen where id = v_ouder) then
    perform privaat.boek_fout('geen_profiel', 'Vul eerst je gegevens in bij Mijn account.');
  end if;
  if p_actie not in ('vasthouden', 'bevestigen', 'loslaten', 'afzeggen') then
    perform privaat.boek_fout('actie_onbekend', 'Onbekende actie.');
  end if;

  -- Rijvergrendeling: wie tegelijk de laatste plek wil, komt na elkaar aan de beurt.
  select * into m from public.lesmomenten where id = p_lesmoment for update;
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet.'); end if;
  select * into s from public.lessoorten where id = m.lessoort_id;

  -- Verlopen plekken van deze les opruimen, zodat de unieke index een nieuwe poging toelaat.
  update public.boekingen set status = 'vervallen', vastgehouden_tot = null, gewijzigd_op = now()
    where lesmoment_id = m.id and status = 'vastgehouden' and vastgehouden_tot <= now();

  if p_actie = 'vasthouden' then
    if m.status <> 'open' then perform privaat.boek_fout('les_dicht', 'Deze les staat niet open voor aanmelden.'); end if;
    if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
    if s.doelgroep = 'kinderen' then
      if cardinality(v_kinderen) = 0 then perform privaat.boek_fout('kind_nodig', 'Kies welk kind je aanmeldt.'); end if;
      if cardinality(v_kinderen) <> (select count(distinct k) from unnest(v_kinderen) k) then
        perform privaat.boek_fout('kind_dubbel', 'Je hebt een kind twee keer gekozen.');
      end if;
      if (select count(*) from public.kinderen where id = any (v_kinderen) and ouder_id = v_ouder) <> cardinality(v_kinderen) then
        perform privaat.boek_fout('kind_onbekend', 'Dit kind staat niet bij jouw account.');
      end if;
      if exists (select 1 from public.boekingen where lesmoment_id = m.id and kind_id = any (v_kinderen)
                 and status in ('vastgehouden', 'bevestigd')) then
        perform privaat.boek_fout('al_geboekt', 'Een van deze kinderen staat al voor deze les ingeschreven.');
      end if;
      v_aantal := cardinality(v_kinderen);
    else
      if cardinality(v_kinderen) > 0 then perform privaat.boek_fout('geen_kinderles', 'Dit is een les voor volwassenen.'); end if;
      if exists (select 1 from public.boekingen where lesmoment_id = m.id and ouder_id = v_ouder and kind_id is null
                 and status in ('vastgehouden', 'bevestigd')) then
        perform privaat.boek_fout('al_geboekt', 'Je staat al voor deze les ingeschreven.');
      end if;
      v_aantal := 1;
    end if;
    if privaat.bezet(m.id) + v_aantal > m.capaciteit then
      perform privaat.boek_fout('les_vol', case when m.capaciteit - privaat.bezet(m.id) > 0
        then 'Er zijn niet genoeg plekken meer vrij voor iedereen die je wilt aanmelden.'
        else 'Deze les is vol.' end);
    end if;
    if s.doelgroep = 'kinderen' then
      insert into public.boekingen (lesmoment_id, ouder_id, kind_id, status, vastgehouden_tot)
        select m.id, v_ouder, k, 'vastgehouden', v_tot from unnest(v_kinderen) k;
    else
      insert into public.boekingen (lesmoment_id, ouder_id, status, vastgehouden_tot)
        values (m.id, v_ouder, 'vastgehouden', v_tot);
    end if;
    return jsonb_build_object('vastgehouden', v_aantal, 'vastgehouden_tot', v_tot,
                              'vrij', m.capaciteit - privaat.bezet(m.id));

  elsif p_actie = 'bevestigen' then
    update public.boekingen set status = 'bevestigd', bevestigd_op = now(), vastgehouden_tot = null, gewijzigd_op = now()
      where lesmoment_id = m.id and ouder_id = v_ouder and status = 'vastgehouden';
    get diagnostics n = row_count;
    if n = 0 then
      perform privaat.boek_fout('niets_vastgehouden', 'Je plek wordt niet meer vastgehouden. Kies opnieuw.');
    end if;
    return jsonb_build_object('bevestigd', n);

  elsif p_actie = 'loslaten' then
    update public.boekingen set status = 'vervallen', vastgehouden_tot = null, gewijzigd_op = now()
      where lesmoment_id = m.id and ouder_id = v_ouder and status = 'vastgehouden';
    get diagnostics n = row_count;
    return jsonb_build_object('losgelaten', n);

  else -- afzeggen
    if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
    update public.boekingen set status = 'afgezegd', vastgehouden_tot = null, gewijzigd_op = now()
      where lesmoment_id = m.id and ouder_id = v_ouder and status in ('vastgehouden', 'bevestigd')
        and (cardinality(v_kinderen) = 0 or kind_id = any (v_kinderen));
    get diagnostics n = row_count;
    if n = 0 then perform privaat.boek_fout('boeking_onbekend', 'Er is geen aanmelding om af te zeggen.'); end if;
    return jsonb_build_object('afgezegd', n);
  end if;
end $$;

-- Open lesmomenten in de toekomst met vrije plekken, zonder namen. Optioneel gefilterd op lestype (lesblok).
create or replace function public.aanbod(p_lesblok uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'begint_op', m.begint_op, 'les', s.naam, 'doelgroep', s.doelgroep, 'duur_minuten', s.duur_minuten,
      'toelichting', s.toelichting, 'lesblok_id', s.lesblok_id, 'plekken', m.capaciteit,
      'vrij', greatest(m.capaciteit - privaat.bezet(m.id), 0))
      order by m.begint_op), '[]'::jsonb)
  from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
  where m.status = 'open' and m.begint_op > now()
    and (p_lesblok is null or s.lesblok_id = p_lesblok);
$$;

-- Beheer: lesmomenten van twee dagen terug tot ver vooruit, met de deelnemers (alleen bevestigd).
create or replace function public.beheer_rooster()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log eerst in.' using errcode = '42501'; end if;
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'les', s.naam, 'doelgroep', s.doelgroep, 'duur_minuten', s.duur_minuten, 'begint_op', m.begint_op,
      'status', m.status, 'capaciteit', m.capaciteit, 'bezet', privaat.bezet(m.id),
      'deelnemers', coalesce((select jsonb_agg(jsonb_build_object(
          'boeking_id', b.id,
          'kind', k.voornaam,
          'voornaam', coalesce(k.voornaam, p.voornaam),
          'achternaam', p.achternaam,
          'ouder_voornaam', p.voornaam,
          'ouder_telefoon', p.telefoon,
          'ouder_email', u.email)
          order by p.achternaam, coalesce(k.voornaam, p.voornaam))
        from public.boekingen b
        join public.profielen p on p.id = b.ouder_id
        join auth.users u on u.id = b.ouder_id
        left join public.kinderen k on k.id = b.kind_id
        where b.lesmoment_id = m.id and b.status = 'bevestigd'), '[]'::jsonb))
      order by m.begint_op)
    from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
    where m.begint_op > now() - interval '2 days'), '[]'::jsonb);
end $$;

revoke execute on function privaat.boek_fout(text, text), privaat.bezet(uuid), privaat.kinderen_max(),
  privaat.profiel_bij_registratie(), privaat.laatste_inlog_bijwerken() from public;
revoke all on function public.boek(text, uuid, uuid[]) from public, anon;
grant execute on function public.boek(text, uuid, uuid[]) to authenticated;
revoke all on function public.aanbod(uuid) from public;
grant execute on function public.aanbod(uuid) to anon, authenticated;
revoke all on function public.beheer_rooster() from public, anon;
grant execute on function public.beheer_rooster() to authenticated;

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

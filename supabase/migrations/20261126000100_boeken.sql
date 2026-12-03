-- Boeken en betalen (demo, branch boeken-demo). Niet voor productie voordat Judith de spelregels heeft bevestigd.
-- Uitgangspunten:
--  * Bezoekers lezen en schrijven nooit rechtstreeks in de tabellen. Alles loopt via functies die de
--    spelregels afdwingen. Beheerders (privaat.is_beheerder) lezen alles en beheren het aanbod.
--  * Een cursist logt niet in. Hij heeft een toegangscode (uuid) die in de link naar "Mijn lessen" zit.
--    In proefmodus geeft een functie die code terug aan het scherm; buiten proefmodus hoort de link
--    alleen per mail te gaan. Die mail is nog niet gebouwd.
--  * Spelregels uit de intake van 4-11-2026 (vraag 26): kaart twaalf maanden geldig vanaf aankoop,
--    kosteloos afzeggen of verzetten tot 24 uur voor de les, daarna of bij niet komen is de strip weg,
--    volwassenenkaart niet geldig voor de Kids Studio.
--  * Betalen is in de demo nagebootst. De statussen en het vasthouden van een plek tijdens een
--    openstaande betaling zitten wel in het model, zodat een echte betaaldienst er later op past.

create table public.boek_instellingen (
  id boolean primary key default true check (id),
  proefmodus boolean not null default false,
  betaaltermijn_minuten integer not null default 15 check (betaaltermijn_minuten between 1 and 120),
  afzegtermijn_uren integer not null default 24 check (afzegtermijn_uren between 0 and 168)
);
insert into public.boek_instellingen (id) values (true);
comment on column public.boek_instellingen.proefmodus is
  'true = nagebootst betalen toegestaan en de toegangscode komt terug op het scherm. Op productie altijd false.';

create table public.lessoorten (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique check (naam = btrim(naam) and char_length(naam) between 1 and 60),
  doelgroep text not null default 'volwassenen' check (doelgroep in ('volwassenen', 'kinderen')),
  strip_geldig boolean not null default true,
  prijs_cent integer not null check (prijs_cent between 0 and 100000),
  duur_minuten integer not null default 120 check (duur_minuten between 15 and 600),
  max_deelnemers integer not null default 8 check (max_deelnemers between 1 and 50),
  zichtbaar boolean not null default true,
  constraint kinderles_geen_strip check (doelgroep = 'volwassenen' or not strip_geldig)
);

create table public.lesmomenten (
  id uuid primary key default gen_random_uuid(),
  lessoort_id uuid not null references public.lessoorten (id),
  begint_op timestamptz not null,
  max_deelnemers integer not null check (max_deelnemers between 1 and 50),
  status text not null default 'gepland' check (status in ('gepland', 'afgezegd')),
  constraint lesmoment_uniek unique (lessoort_id, begint_op)
);
create index lesmomenten_begint_op on public.lesmomenten (begint_op);

create table public.kaartsoorten (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique check (char_length(naam) between 1 and 60),
  strippen integer not null check (strippen between 1 and 100),
  prijs_cent integer not null check (prijs_cent between 0 and 1000000),
  geldig_maanden integer not null default 12 check (geldig_maanden between 1 and 60),
  zichtbaar boolean not null default true
);

create table public.klanten (
  id uuid primary key default gen_random_uuid(),
  voornaam text not null check (voornaam = btrim(voornaam) and char_length(voornaam) between 1 and 60),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 5 and 254 and email like '%_@_%._%'),
  toegangscode uuid not null unique default gen_random_uuid(),
  aangemaakt_op timestamptz not null default now(),
  constraint klanten_email_uniek unique (email)
);

create table public.strippenkaarten (
  id uuid primary key default gen_random_uuid(),
  klant_id uuid not null references public.klanten (id),
  kaartsoort_id uuid not null references public.kaartsoorten (id),
  strippen_totaal integer not null check (strippen_totaal between 1 and 100),
  status text not null default 'wacht_op_betaling' check (status in ('wacht_op_betaling', 'actief', 'vervallen')),
  gekocht_op timestamptz,
  geldig_tot timestamptz,
  aangemaakt_op timestamptz not null default now(),
  constraint actieve_kaart_heeft_data check (status <> 'actief' or (gekocht_op is not null and geldig_tot is not null))
);
create index strippenkaarten_klant on public.strippenkaarten (klant_id);

create table public.boekingen (
  id uuid primary key default gen_random_uuid(),
  lesmoment_id uuid not null references public.lesmomenten (id),
  klant_id uuid not null references public.klanten (id),
  betaalwijze text not null check (betaalwijze in ('strip', 'los')),
  kaart_id uuid references public.strippenkaarten (id),
  status text not null check (status in (
    'wacht_op_betaling', 'geboekt', 'afgezegd', 'te_laat_afgezegd', 'niet_gekomen', 'vervallen', 'les_afgezegd')),
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op timestamptz not null default now(),
  constraint strip_heeft_kaart check ((betaalwijze = 'strip') = (kaart_id is not null))
);
-- Eén lopende boeking per persoon per lesmoment.
create unique index boekingen_een_per_klant on public.boekingen (lesmoment_id, klant_id)
  where status in ('wacht_op_betaling', 'geboekt');
create index boekingen_klant on public.boekingen (klant_id);

-- Elke strip die af- of bijgaat is één regel. Het saldo is het totaal van de kaart plus de som van deze regels.
create table public.kaartmutaties (
  id uuid primary key default gen_random_uuid(),
  kaart_id uuid not null references public.strippenkaarten (id),
  boeking_id uuid references public.boekingen (id),
  aantal integer not null check (aantal in (-1, 1)),
  reden text not null check (reden in ('geboekt', 'op_tijd_afgezegd', 'verzet', 'les_afgezegd')),
  op timestamptz not null default now()
);
create index kaartmutaties_kaart on public.kaartmutaties (kaart_id);

create table public.betalingen (
  id uuid primary key default gen_random_uuid(),
  klant_id uuid not null references public.klanten (id),
  soort text not null check (soort in ('losse_les', 'strippenkaart')),
  boeking_id uuid references public.boekingen (id),
  kaart_id uuid references public.strippenkaarten (id),
  bedrag_cent integer not null check (bedrag_cent between 0 and 1000000),
  status text not null default 'open' check (status in ('open', 'betaald', 'mislukt', 'afgebroken', 'verlopen', 'terug_te_betalen')),
  aangemaakt_op timestamptz not null default now(),
  verloopt_op timestamptz not null,
  afgehandeld_op timestamptz,
  constraint betaling_voor_een_ding check ((soort = 'losse_les') = (boeking_id is not null) and (soort = 'strippenkaart') = (kaart_id is not null))
);
create index betalingen_boeking on public.betalingen (boeking_id);

-- ---------------------------------------------------------------------------------------------
-- Rechten: tabellen dicht voor bezoekers, beheerders lezen alles en beheren het aanbod.
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['boek_instellingen', 'lessoorten', 'lesmomenten', 'kaartsoorten', 'klanten',
                           'strippenkaarten', 'boekingen', 'kaartmutaties', 'betalingen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy "Beheerders lezen %s" on public.%I for select to authenticated using ((select privaat.is_beheerder()))', t, t);
  end loop;
  foreach t in array array['lessoorten', 'lesmomenten', 'kaartsoorten'] loop
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy "Beheerders voegen toe aan %s" on public.%I for insert to authenticated with check ((select privaat.is_beheerder()))', t, t);
    execute format('create policy "Beheerders wijzigen %s" on public.%I for update to authenticated using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()))', t, t);
    execute format('create policy "Beheerders verwijderen uit %s" on public.%I for delete to authenticated using ((select privaat.is_beheerder()))', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Hulpfuncties (schema privaat, niet aan te roepen via de API)
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.boek_fout(code text, bericht text)
returns void language plpgsql set search_path = '' as $$
begin
  -- P0001 met een vaste code in "detail": de site vertaalt de code naar een zin voor de bezoeker.
  raise exception '%', bericht using errcode = 'P0001', detail = code;
end $$;

create or replace function privaat.proefmodus()
returns boolean language sql stable security definer set search_path = '' as $$
  select proefmodus from public.boek_instellingen;
$$;

-- Bezette plekken: geboekt, plus plekken die wachten op een betaling die nog niet verlopen is.
create or replace function privaat.bezet(p_lesmoment uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.boekingen b
  where b.lesmoment_id = p_lesmoment
    and (b.status = 'geboekt'
      or (b.status = 'wacht_op_betaling' and exists (
            select 1 from public.betalingen p
            where p.boeking_id = b.id and p.status = 'open' and p.verloopt_op > now())));
$$;

create or replace function privaat.saldo(p_kaart uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select k.strippen_totaal + coalesce((select sum(m.aantal) from public.kaartmutaties m where m.kaart_id = k.id), 0)::integer
  from public.strippenkaarten k where k.id = p_kaart;
$$;

create or replace function privaat.klant_van_code(p_code uuid)
returns public.klanten language plpgsql stable security definer set search_path = '' as $$
declare k public.klanten;
begin
  select * into k from public.klanten where toegangscode = p_code;
  if not found then perform privaat.boek_fout('onbekende_code', 'Deze link klopt niet.'); end if;
  return k;
end $$;

create or replace function privaat.klant_voor(p_voornaam text, p_email text)
returns public.klanten language plpgsql security definer set search_path = '' as $$
declare k public.klanten; v_email text := lower(btrim(coalesce(p_email, ''))); v_naam text := btrim(coalesce(p_voornaam, ''));
begin
  if char_length(v_naam) not between 1 and 60 then perform privaat.boek_fout('naam_ongeldig', 'Vul je voornaam in.'); end if;
  if char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%' then
    perform privaat.boek_fout('email_ongeldig', 'Vul een geldig e-mailadres in.');
  end if;
  insert into public.klanten (voornaam, email) values (v_naam, v_email)
    on conflict (email) do nothing;
  select * into k from public.klanten where email = v_email;
  return k;
end $$;

-- Vergrendelt het lesmoment en controleert of er geboekt kan worden. Geeft het lesmoment terug.
create or replace function privaat.lesmoment_boekbaar(p_lesmoment uuid, p_klant uuid)
returns public.lesmomenten language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten;
begin
  -- Rijvergrendeling: twee mensen die tegelijk de laatste plek willen, komen na elkaar aan de beurt.
  select * into m from public.lesmomenten where id = p_lesmoment for update;
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet.'); end if;
  if m.status <> 'gepland' then perform privaat.boek_fout('les_afgezegd', 'Deze les gaat niet door.'); end if;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
  if exists (select 1 from public.boekingen b where b.lesmoment_id = m.id and b.klant_id = p_klant
             and (b.status = 'geboekt' or (b.status = 'wacht_op_betaling' and exists (
                   select 1 from public.betalingen p where p.boeking_id = b.id and p.status = 'open' and p.verloopt_op > now())))) then
    perform privaat.boek_fout('al_geboekt', 'Je hebt deze les al geboekt.');
  end if;
  if privaat.bezet(m.id) >= m.max_deelnemers then perform privaat.boek_fout('les_vol', 'Deze les is vol.'); end if;
  -- Een verlopen poging van dezelfde persoon opruimen, zodat de unieke index een nieuwe poging toelaat.
  update public.boekingen set status = 'vervallen', gewijzigd_op = now()
    where lesmoment_id = m.id and klant_id = p_klant and status = 'wacht_op_betaling';
  update public.betalingen p set status = 'verlopen', afgehandeld_op = now()
    from public.boekingen b
    where p.boeking_id = b.id and b.lesmoment_id = m.id and b.klant_id = p_klant and p.status = 'open' and b.status = 'vervallen';
  return m;
end $$;

-- Boekt met een strip. Kiest de kaart die het eerst verloopt. De kaart moet op de lesdag nog geldig zijn.
create or replace function privaat.boek_strip(p_klant uuid, p_lesmoment uuid, p_reden text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten; s public.lessoorten; v_kaart uuid; v_boeking uuid;
begin
  m := privaat.lesmoment_boekbaar(p_lesmoment, p_klant);
  select * into s from public.lessoorten where id = m.lessoort_id;
  if not s.strip_geldig then perform privaat.boek_fout('strip_niet_geldig', 'Voor deze les kun je geen strip gebruiken.'); end if;
  select k.id into v_kaart
    from public.strippenkaarten k
    where k.klant_id = p_klant and k.status = 'actief' and k.geldig_tot >= m.begint_op and privaat.saldo(k.id) > 0
    order by k.geldig_tot, k.gekocht_op
    limit 1
    for update;
  if v_kaart is null then
    if exists (select 1 from public.strippenkaarten k where k.klant_id = p_klant and k.status = 'actief'
               and k.geldig_tot < m.begint_op and privaat.saldo(k.id) > 0) then
      perform privaat.boek_fout('kaart_verlopen_op_lesdag', 'Je strippenkaart is op de dag van deze les niet meer geldig.');
    end if;
    perform privaat.boek_fout('geen_strippen', 'Je hebt geen strippen meer.');
  end if;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, kaart_id, status)
    values (m.id, p_klant, 'strip', v_kaart, 'geboekt') returning id into v_boeking;
  insert into public.kaartmutaties (kaart_id, boeking_id, aantal, reden) values (v_kaart, v_boeking, -1, 'geboekt');
  return v_boeking;
end $$;

-- Zegt een boeking af. Op tijd: strip terug, of de betaling van een losse les op "terug te betalen".
-- Te laat: de strip of het lesgeld is weg. Geeft terug of het op tijd was.
create or replace function privaat.zeg_af(p_klant uuid, p_boeking uuid, p_reden text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b public.boekingen; m public.lesmomenten; v_uren integer; v_op_tijd boolean;
begin
  select * into b from public.boekingen where id = p_boeking and klant_id = p_klant for update;
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze boeking bestaat niet.'); end if;
  if b.status <> 'geboekt' then perform privaat.boek_fout('niet_af_te_zeggen', 'Deze boeking kun je niet meer afzeggen.'); end if;
  select * into m from public.lesmomenten where id = b.lesmoment_id;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
  select afzegtermijn_uren into v_uren from public.boek_instellingen;
  -- De grens ligt een vast aantal uren voor de lestijd. Precies op de grens telt nog als op tijd.
  v_op_tijd := now() <= m.begint_op - make_interval(hours => v_uren);
  if v_op_tijd then
    update public.boekingen set status = 'afgezegd', gewijzigd_op = now() where id = b.id;
    if b.betaalwijze = 'strip' then
      insert into public.kaartmutaties (kaart_id, boeking_id, aantal, reden) values (b.kaart_id, b.id, 1, p_reden);
    else
      update public.betalingen set status = 'terug_te_betalen', afgehandeld_op = now()
        where boeking_id = b.id and status = 'betaald';
    end if;
  else
    update public.boekingen set status = 'te_laat_afgezegd', gewijzigd_op = now() where id = b.id;
  end if;
  return v_op_tijd;
end $$;

revoke execute on all functions in schema privaat from public;
grant execute on function privaat.is_beheerder() to authenticated;
grant execute on function privaat.interesses_geldig(text[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- Functies voor de site (bezoekers)
-- ---------------------------------------------------------------------------------------------

-- Alles wat de boekpagina nodig heeft in één keer: lessen, kaarten en de agenda met vrije plekken.
create or replace function public.boek_aanbod()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'proefmodus', privaat.proefmodus(),
    'afzegtermijn_uren', (select afzegtermijn_uren from public.boek_instellingen),
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'naam', k.naam, 'strippen', k.strippen, 'prijs_cent', k.prijs_cent, 'geldig_maanden', k.geldig_maanden)
        order by k.strippen) from public.kaartsoorten k where k.zichtbaar), '[]'::jsonb),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'begint_op', m.begint_op, 'les', s.naam, 'doelgroep', s.doelgroep, 'strip_geldig', s.strip_geldig,
        'prijs_cent', s.prijs_cent, 'duur_minuten', s.duur_minuten, 'status', m.status,
        'vrij', greatest(m.max_deelnemers - privaat.bezet(m.id), 0), 'plekken', m.max_deelnemers)
        order by m.begint_op)
      from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
      where s.zichtbaar and m.begint_op > now() and m.begint_op < now() + interval '10 weeks'), '[]'::jsonb));
$$;

-- Losse les boeken: houdt de plek vast en maakt een openstaande betaling.
create or replace function public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; m public.lesmomenten; s public.lessoorten; v_boeking uuid; v_betaling uuid; v_min integer;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  m := privaat.lesmoment_boekbaar(p_lesmoment, k.id);
  select * into s from public.lessoorten where id = m.lessoort_id;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
    values (m.id, k.id, 'los', 'wacht_op_betaling') returning id into v_boeking;
  insert into public.betalingen (klant_id, soort, boeking_id, bedrag_cent, verloopt_op)
    values (k.id, 'losse_les', v_boeking, s.prijs_cent, now() + make_interval(mins => v_min)) returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $$;

-- Strippenkaart kopen: de kaart wordt pas actief als de betaling binnen is.
create or replace function public.koop_strippenkaart(p_kaartsoort uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; ks public.kaartsoorten; v_kaart uuid; v_betaling uuid; v_min integer;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  select * into ks from public.kaartsoorten where id = p_kaartsoort and zichtbaar;
  if not found then perform privaat.boek_fout('kaart_onbekend', 'Deze strippenkaart bestaat niet.'); end if;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal)
    values (k.id, ks.id, ks.strippen) returning id into v_kaart;
  insert into public.betalingen (klant_id, soort, kaart_id, bedrag_cent, verloopt_op)
    values (k.id, 'strippenkaart', v_kaart, ks.prijs_cent, now() + make_interval(mins => v_min)) returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $$;

-- Wat het betaalscherm toont. Het id van de betaling is zelf het geheim (uuid).
create or replace function public.betaling_bekijken(p_betaling uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.betalingen; v jsonb;
begin
  select * into p from public.betalingen where id = p_betaling;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  select jsonb_build_object(
    'id', p.id, 'soort', p.soort, 'bedrag_cent', p.bedrag_cent,
    'status', case when p.status = 'open' and p.verloopt_op <= now() then 'verlopen' else p.status end,
    'verloopt_op', p.verloopt_op,
    'omschrijving', case p.soort
      when 'losse_les' then (select s.naam from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id
                             join public.lessoorten s on s.id = m.lessoort_id where b.id = p.boeking_id)
      else (select ks.naam from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id where k.id = p.kaart_id) end,
    'les_begint_op', (select m.begint_op from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id where b.id = p.boeking_id),
    'proefmodus', privaat.proefmodus(),
    -- Alleen in proefmodus en alleen na een geslaagde betaling komt de link naar "Mijn lessen" op het scherm.
    'toegangscode', case when privaat.proefmodus() and p.status = 'betaald'
                         then (select k.toegangscode from public.klanten k where k.id = p.klant_id) end
  ) into v;
  return v;
end $$;

-- Verwerkt de uitkomst van een betaling. Twee keer dezelfde melding verandert niets (idempotent).
-- Bij een echte betaaldienst roept alleen de server dit aan, na controle bij de betaaldienst.
create or replace function privaat.verwerk_betaling(p_betaling uuid, p_uitkomst text)
returns text language plpgsql security definer set search_path = '' as $$
declare p public.betalingen; m public.lesmomenten; ks public.kaartsoorten;
begin
  if p_uitkomst not in ('betaald', 'mislukt', 'afgebroken') then
    perform privaat.boek_fout('uitkomst_ongeldig', 'Onbekende uitkomst.');
  end if;
  select * into p from public.betalingen where id = p_betaling for update;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  if p.status <> 'open' then return p.status; end if;  -- al afgehandeld: niets doen

  if p.verloopt_op <= now() and p_uitkomst <> 'betaald' then p_uitkomst := 'verlopen'; end if;

  if p.soort = 'losse_les' then
    if p_uitkomst = 'betaald' then
      -- De plek was vastgehouden. Is de termijn verstreken en is de les intussen vol, dan gaat het geld terug.
      select * into m from public.lesmomenten
        where id = (select lesmoment_id from public.boekingen where id = p.boeking_id) for update;
      if p.verloopt_op <= now() and (m.status <> 'gepland' or privaat.bezet(m.id) >= m.max_deelnemers) then
        update public.boekingen set status = 'vervallen', gewijzigd_op = now() where id = p.boeking_id;
        update public.betalingen set status = 'terug_te_betalen', afgehandeld_op = now() where id = p.id;
        return 'terug_te_betalen';
      end if;
      update public.boekingen set status = 'geboekt', gewijzigd_op = now() where id = p.boeking_id;
    else
      update public.boekingen set status = 'vervallen', gewijzigd_op = now() where id = p.boeking_id;
    end if;
  else
    if p_uitkomst = 'betaald' then
      select ks2.* into ks from public.strippenkaarten k join public.kaartsoorten ks2 on ks2.id = k.kaartsoort_id where k.id = p.kaart_id;
      update public.strippenkaarten
        set status = 'actief', gekocht_op = now(), geldig_tot = now() + make_interval(months => ks.geldig_maanden)
        where id = p.kaart_id;
    else
      update public.strippenkaarten set status = 'vervallen' where id = p.kaart_id;
    end if;
  end if;
  update public.betalingen set status = p_uitkomst, afgehandeld_op = now() where id = p.id;
  return p_uitkomst;
end $$;
revoke execute on function privaat.verwerk_betaling(uuid, text) from public;

-- Het nagebootste betaalscherm. Werkt alleen in proefmodus.
create or replace function public.proef_betaling_afronden(p_betaling uuid, p_uitkomst text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not privaat.proefmodus() then perform privaat.boek_fout('geen_proefmodus', 'Proefbetalen staat uit.'); end if;
  return jsonb_build_object('status', privaat.verwerk_betaling(p_betaling, p_uitkomst));
end $$;

-- "Mijn lessen": saldo, kaarten en boekingen van één cursist.
create or replace function public.mijn_overzicht(p_code uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k public.klanten; v_uren integer;
begin
  k := privaat.klant_van_code(p_code);
  select afzegtermijn_uren into v_uren from public.boek_instellingen;
  return jsonb_build_object(
    'voornaam', k.voornaam,
    'afzegtermijn_uren', v_uren,
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'naam', ks.naam, 'strippen_totaal', c.strippen_totaal, 'saldo', privaat.saldo(c.id),
        'gekocht_op', c.gekocht_op, 'geldig_tot', c.geldig_tot, 'verlopen', c.geldig_tot < now())
        order by c.geldig_tot)
      from public.strippenkaarten c join public.kaartsoorten ks on ks.id = c.kaartsoort_id
      where c.klant_id = k.id and c.status = 'actief'), '[]'::jsonb),
    'boekingen', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'lesmoment_id', m.id, 'les', s.naam, 'begint_op', m.begint_op, 'duur_minuten', s.duur_minuten,
        'status', b.status, 'betaalwijze', b.betaalwijze,
        'kosteloos_tot', m.begint_op - make_interval(hours => v_uren),
        'kan_kosteloos', b.status = 'geboekt' and now() <= m.begint_op - make_interval(hours => v_uren),
        'kan_afzeggen', b.status = 'geboekt' and m.begint_op > now())
        order by m.begint_op)
      from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id join public.lessoorten s on s.id = m.lessoort_id
      where b.klant_id = k.id and b.status not in ('wacht_op_betaling', 'vervallen')), '[]'::jsonb));
end $$;

create or replace function public.boek_met_strip(p_code uuid, p_lesmoment uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten;
begin
  k := privaat.klant_van_code(p_code);
  return jsonb_build_object('boeking_id', privaat.boek_strip(k.id, p_lesmoment, 'geboekt'));
end $$;

create or replace function public.zeg_boeking_af(p_code uuid, p_boeking uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten;
begin
  k := privaat.klant_van_code(p_code);
  return jsonb_build_object('op_tijd', privaat.zeg_af(k.id, p_boeking, 'op_tijd_afgezegd'));
end $$;

-- Verzetten kan alleen kosteloos, dus tot de afzegtermijn, en alleen voor een les die met een strip is geboekt.
-- Afzeggen en opnieuw boeken gebeuren in één keer: lukt het boeken niet, dan blijft de oude boeking staan.
create or replace function public.verzet_boeking(p_code uuid, p_boeking uuid, p_nieuw_lesmoment uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; b public.boekingen; v_nieuw uuid;
begin
  k := privaat.klant_van_code(p_code);
  select * into b from public.boekingen where id = p_boeking and klant_id = k.id;
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze boeking bestaat niet.'); end if;
  if b.betaalwijze <> 'strip' then perform privaat.boek_fout('verzetten_alleen_strip', 'Een losse les kun je niet zelf verzetten.'); end if;
  if b.lesmoment_id = p_nieuw_lesmoment then perform privaat.boek_fout('zelfde_les', 'Kies een andere les.'); end if;
  if not privaat.zeg_af(k.id, b.id, 'verzet') then
    perform privaat.boek_fout('te_laat_om_te_verzetten', 'Verzetten kan tot 24 uur voor de les.');
  end if;
  v_nieuw := privaat.boek_strip(k.id, p_nieuw_lesmoment, 'geboekt');
  return jsonb_build_object('boeking_id', v_nieuw);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Functies voor het beheer
-- ---------------------------------------------------------------------------------------------
create or replace function public.beheer_rooster()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'les', s.naam, 'begint_op', m.begint_op, 'status', m.status, 'plekken', m.max_deelnemers,
      'bezet', privaat.bezet(m.id),
      'deelnemers', coalesce((select jsonb_agg(jsonb_build_object(
          'boeking_id', b.id, 'voornaam', k.voornaam, 'email', k.email, 'status', b.status, 'betaalwijze', b.betaalwijze)
          order by b.aangemaakt_op)
        from public.boekingen b join public.klanten k on k.id = b.klant_id
        where b.lesmoment_id = m.id and b.status in ('geboekt', 'te_laat_afgezegd', 'niet_gekomen')), '[]'::jsonb))
      order by m.begint_op)
    from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
    where m.begint_op > now() - interval '2 days' and m.begint_op < now() + interval '10 weeks'), '[]'::jsonb);
end $$;

-- Niet komen opdagen: de strip of het lesgeld blijft weg, de boeking krijgt de status "niet gekomen".
create or replace function public.beheer_niet_gekomen(p_boeking uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  update public.boekingen set status = 'niet_gekomen', gewijzigd_op = now() where id = p_boeking and status = 'geboekt';
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze boeking is niet (meer) geboekt.'); end if;
end $$;

-- De docent zegt een les af: iedereen krijgt de strip terug, losse lessen komen op "terug te betalen".
create or replace function public.beheer_les_afzeggen(p_lesmoment uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare b public.boekingen; n integer := 0;
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  update public.lesmomenten set status = 'afgezegd' where id = p_lesmoment and status = 'gepland';
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet of is al afgezegd.'); end if;
  for b in select * from public.boekingen where lesmoment_id = p_lesmoment and status in ('geboekt', 'wacht_op_betaling') for update loop
    update public.boekingen set status = 'les_afgezegd', gewijzigd_op = now() where id = b.id;
    if b.betaalwijze = 'strip' then
      insert into public.kaartmutaties (kaart_id, boeking_id, aantal, reden) values (b.kaart_id, b.id, 1, 'les_afgezegd');
    else
      update public.betalingen set status = 'terug_te_betalen', afgehandeld_op = now() where boeking_id = b.id and status = 'betaald';
      update public.betalingen set status = 'verlopen', afgehandeld_op = now() where boeking_id = b.id and status = 'open';
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Rechten op de functies: bezoekersfuncties voor anon en ingelogd, beheerfuncties alleen ingelogd.
do $$
declare f text;
begin
  foreach f in array array[
    'boek_aanbod()', 'boek_losse_les(uuid, text, text)', 'koop_strippenkaart(uuid, text, text)',
    'betaling_bekijken(uuid)', 'proef_betaling_afronden(uuid, text)', 'mijn_overzicht(uuid)',
    'boek_met_strip(uuid, uuid)', 'zeg_boeking_af(uuid, uuid)', 'verzet_boeking(uuid, uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  foreach f in array array['beheer_rooster()', 'beheer_niet_gekomen(uuid)', 'beheer_les_afzeggen(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

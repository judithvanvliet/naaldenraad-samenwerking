-- Een cursus als pakket: een vaste reeks lessen die iemand in één keer boekt en betaalt.
-- De lessen van een cursus zijn gewone lesmomenten met een verwijzing naar de cursus. Ze zijn niet los te boeken,
-- niet met een strip te betalen en niet zelf af te zeggen of te verzetten.

create table public.cursussen (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique check (naam = btrim(naam) and char_length(naam) between 1 and 60),
  prijs_cent integer not null check (prijs_cent between 0 and 1000000),
  toelichting text not null default '' check (char_length(toelichting) <= 300),
  zichtbaar boolean not null default true
);

alter table public.lesmomenten add column cursus_id uuid references public.cursussen (id);
create index lesmomenten_cursus on public.lesmomenten (cursus_id) where cursus_id is not null;

create table public.cursusdeelnames (
  id uuid primary key default gen_random_uuid(),
  cursus_id uuid not null references public.cursussen (id),
  klant_id uuid not null references public.klanten (id),
  status text not null default 'wacht_op_betaling' check (status in ('wacht_op_betaling', 'actief', 'vervallen')),
  aangemaakt_op timestamptz not null default now()
);
-- Eén lopende deelname per persoon per cursus.
create unique index cursusdeelnames_een_per_klant on public.cursusdeelnames (cursus_id, klant_id)
  where status in ('wacht_op_betaling', 'actief');

alter table public.boekingen add column deelname_id uuid references public.cursusdeelnames (id);
alter table public.boekingen drop constraint boekingen_betaalwijze_check;
alter table public.boekingen add constraint boekingen_betaalwijze_check check (betaalwijze in ('strip', 'los', 'cursus'));
alter table public.boekingen add constraint cursus_heeft_deelname check ((betaalwijze = 'cursus') = (deelname_id is not null));
create index boekingen_deelname on public.boekingen (deelname_id) where deelname_id is not null;

alter table public.betalingen add column deelname_id uuid references public.cursusdeelnames (id);
alter table public.betalingen drop constraint betalingen_soort_check;
alter table public.betalingen add constraint betalingen_soort_check check (soort in ('losse_les', 'strippenkaart', 'cursus'));
alter table public.betalingen drop constraint betaling_voor_een_ding;
alter table public.betalingen add constraint betaling_voor_een_ding check (
  (soort = 'losse_les') = (boeking_id is not null)
  and (soort = 'strippenkaart') = (kaart_id is not null)
  and (soort = 'cursus') = (deelname_id is not null));

-- Rechten: zelfde patroon als de andere tabellen. Beheerders lezen alles en beheren de cursussen zelf.
do $$
declare t text;
begin
  foreach t in array array['cursussen', 'cursusdeelnames'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('create policy "Beheerders lezen %s" on public.%I for select to authenticated using ((select privaat.is_beheerder()))', t, t);
  end loop;
  grant insert, update, delete on table public.cursussen to authenticated;
  create policy "Beheerders voegen toe aan cursussen" on public.cursussen for insert to authenticated with check ((select privaat.is_beheerder()));
  create policy "Beheerders wijzigen cursussen" on public.cursussen for update to authenticated using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()));
  create policy "Beheerders verwijderen uit cursussen" on public.cursussen for delete to authenticated using ((select privaat.is_beheerder()));
end $$;

-- Bezette plekken: geboekt, plus plekken die wachten op een betaling die nog niet verlopen is.
-- Bij een cursus hangt de betaling aan de deelname en houdt ze alle lessen tegelijk vast.
create or replace function privaat.bezet(p_lesmoment uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer
  from public.boekingen b
  where b.lesmoment_id = p_lesmoment
    and (b.status = 'geboekt'
      or (b.status = 'wacht_op_betaling' and exists (
            select 1 from public.betalingen p
            where (p.boeking_id = b.id or (b.deelname_id is not null and p.deelname_id = b.deelname_id))
              and p.status = 'open' and p.verloopt_op > now())));
$$;

-- Vergrendelt het lesmoment en controleert of er geboekt kan worden. Een les uit een cursus is niet los te boeken.
create or replace function privaat.lesmoment_boekbaar(p_lesmoment uuid, p_klant uuid)
returns public.lesmomenten language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten;
begin
  -- Rijvergrendeling: twee mensen die tegelijk de laatste plek willen, komen na elkaar aan de beurt.
  select * into m from public.lesmomenten where id = p_lesmoment for update;
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet.'); end if;
  if m.cursus_id is not null then perform privaat.boek_fout('alleen_als_cursus', 'Deze les hoort bij een cursus en boek je als geheel.'); end if;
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

-- Afzeggen: een les uit een cursus kan de cursist niet zelf afzeggen of verzetten.
create or replace function privaat.zeg_af(p_klant uuid, p_boeking uuid, p_reden text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare b public.boekingen; m public.lesmomenten; v_uren integer; v_op_tijd boolean;
begin
  select * into b from public.boekingen where id = p_boeking and klant_id = p_klant for update;
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze boeking bestaat niet.'); end if;
  if b.status <> 'geboekt' then perform privaat.boek_fout('niet_af_te_zeggen', 'Deze boeking kun je niet meer afzeggen.'); end if;
  if b.betaalwijze = 'cursus' then
    perform privaat.boek_fout('cursusles_vast', 'Een les uit een cursus kun je niet zelf afzeggen of verzetten.');
  end if;
  select * into m from public.lesmomenten where id = b.lesmoment_id;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
  select afzegtermijn_uren into v_uren from public.boek_instellingen;
  -- De grens ligt een vast aantal uren voor de lestijd. Precies op de grens telt nog als op tijd.
  v_op_tijd := now() <= m.begint_op - make_interval(hours => v_uren);
  if v_op_tijd then
    update public.boekingen set status = 'afgezegd', gewijzigd_op = now() where id = b.id;
    if b.betaalwijze = 'strip' then
      insert into public.kaartmutaties (kaart_id, boeking_id, aantal, reden) values (b.kaart_id, b.id, 1, p_reden);
    end if;
  else
    update public.boekingen set status = 'te_laat_afgezegd', gewijzigd_op = now() where id = b.id;
  end if;
  return v_op_tijd;
end $$;
revoke execute on function privaat.zeg_af(uuid, uuid, text) from public;
revoke execute on function privaat.lesmoment_boekbaar(uuid, uuid) from public;
revoke execute on function privaat.bezet(uuid) from public;

-- Het aanbod: cursussen apart, en de lessen van een cursus staan niet in de agenda.
create or replace function public.boek_aanbod()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'proefmodus', privaat.proefmodus(),
    'afzegtermijn_uren', (select afzegtermijn_uren from public.boek_instellingen),
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'naam', k.naam, 'doelgroep', k.doelgroep, 'strippen', k.strippen, 'prijs_cent', k.prijs_cent,
        'geldig_maanden', k.geldig_maanden)
        order by k.doelgroep desc, k.strippen) from public.kaartsoorten k where k.zichtbaar), '[]'::jsonb),
    'cursussen', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'naam', c.naam, 'prijs_cent', c.prijs_cent, 'toelichting', c.toelichting,
        'duur_minuten', l.duur_minuten, 'lessen', l.lessen, 'vrij', l.vrij, 'plekken', l.plekken)
        order by l.eerste)
      from public.cursussen c
      join lateral (
        select min(m.begint_op) as eerste, jsonb_agg(m.begint_op order by m.begint_op) as lessen,
               max(s.duur_minuten) as duur_minuten, min(m.max_deelnemers) as plekken,
               greatest(min(m.max_deelnemers - privaat.bezet(m.id)), 0) as vrij
        from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
        where m.cursus_id = c.id and m.status = 'gepland') l on true
      where c.zichtbaar and l.eerste > now()), '[]'::jsonb),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'begint_op', m.begint_op, 'les', s.naam, 'doelgroep', s.doelgroep, 'strip_geldig', s.strip_geldig,
        'prijs_cent', s.prijs_cent, 'duur_minuten', s.duur_minuten, 'status', m.status,
        'vrij', greatest(m.max_deelnemers - privaat.bezet(m.id), 0), 'plekken', m.max_deelnemers)
        order by m.begint_op)
      from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
      where s.zichtbaar and m.cursus_id is null and m.begint_op > now() and m.begint_op < now() + interval '10 weeks'), '[]'::jsonb));
$$;

-- Cursus boeken: houdt in alle lessen een plek vast en maakt één openstaande betaling.
create or replace function public.boek_cursus(p_cursus uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; c public.cursussen; v_deelname uuid; v_betaling uuid; v_min integer;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  -- De vergrendeling op de cursus zet twee mensen die tegelijk de laatste plek willen achter elkaar.
  select * into c from public.cursussen where id = p_cursus and zichtbaar for update;
  if not found then perform privaat.boek_fout('cursus_onbekend', 'Deze cursus bestaat niet.'); end if;
  perform 1 from public.lesmomenten where cursus_id = c.id order by id for update;
  if not exists (select 1 from public.lesmomenten where cursus_id = c.id and status = 'gepland') then
    perform privaat.boek_fout('cursus_onbekend', 'Deze cursus heeft nog geen lessen.');
  end if;
  if (select min(begint_op) from public.lesmomenten where cursus_id = c.id and status = 'gepland') <= now() then
    perform privaat.boek_fout('cursus_gestart', 'Deze cursus is al begonnen.');
  end if;
  if exists (select 1 from public.cursusdeelnames d where d.cursus_id = c.id and d.klant_id = k.id
             and (d.status = 'actief' or (d.status = 'wacht_op_betaling' and exists (
                   select 1 from public.betalingen p where p.deelname_id = d.id and p.status = 'open' and p.verloopt_op > now())))) then
    perform privaat.boek_fout('al_geboekt', 'Je hebt deze cursus al geboekt.');
  end if;
  -- Een verlopen poging van dezelfde persoon opruimen.
  update public.betalingen p set status = 'verlopen', afgehandeld_op = now()
    from public.cursusdeelnames d
    where p.deelname_id = d.id and d.cursus_id = c.id and d.klant_id = k.id and d.status = 'wacht_op_betaling' and p.status = 'open';
  update public.boekingen b set status = 'vervallen', gewijzigd_op = now()
    from public.cursusdeelnames d
    where b.deelname_id = d.id and d.cursus_id = c.id and d.klant_id = k.id and d.status = 'wacht_op_betaling';
  update public.cursusdeelnames set status = 'vervallen'
    where cursus_id = c.id and klant_id = k.id and status = 'wacht_op_betaling';
  if exists (select 1 from public.lesmomenten m where m.cursus_id = c.id and m.status = 'gepland'
             and privaat.bezet(m.id) >= m.max_deelnemers) then
    perform privaat.boek_fout('cursus_vol', 'Deze cursus is vol.');
  end if;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.cursusdeelnames (cursus_id, klant_id) values (c.id, k.id) returning id into v_deelname;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, deelname_id, status)
    select m.id, k.id, 'cursus', v_deelname, 'wacht_op_betaling'
    from public.lesmomenten m where m.cursus_id = c.id and m.status = 'gepland';
  insert into public.betalingen (klant_id, soort, deelname_id, bedrag_cent, verloopt_op)
    values (k.id, 'cursus', v_deelname, c.prijs_cent, now() + make_interval(mins => v_min)) returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $$;
revoke all on function public.boek_cursus(uuid, text, text) from public;
grant execute on function public.boek_cursus(uuid, text, text) to anon, authenticated;

-- Wat het betaalscherm toont, nu ook voor een cursus.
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
      when 'cursus' then (select c.naam from public.cursusdeelnames d join public.cursussen c on c.id = d.cursus_id where d.id = p.deelname_id)
      else (select ks.naam from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id where k.id = p.kaart_id) end,
    'les_begint_op', case p.soort
      when 'cursus' then (select min(m.begint_op) from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id where b.deelname_id = p.deelname_id)
      else (select m.begint_op from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id where b.id = p.boeking_id) end,
    'aantal_lessen', case when p.soort = 'cursus' then (select count(*) from public.boekingen b where b.deelname_id = p.deelname_id) end,
    'proefmodus', privaat.proefmodus(),
    -- Alleen in proefmodus en alleen na een geslaagde betaling komt de link naar "Mijn lessen" op het scherm.
    'toegangscode', case when privaat.proefmodus() and p.status = 'betaald'
                         then (select k.toegangscode from public.klanten k where k.id = p.klant_id) end
  ) into v;
  return v;
end $$;

-- Verwerkt de uitkomst van een betaling. Twee keer dezelfde melding verandert niets (idempotent).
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
  elsif p.soort = 'cursus' then
    if p_uitkomst = 'betaald' then
      perform 1 from public.lesmomenten lm
        where lm.id in (select lesmoment_id from public.boekingen where deelname_id = p.deelname_id) order by lm.id for update;
      -- Te laat betaald en intussen is een van de lessen vol of afgezegd: geen plek, geld terug.
      if p.verloopt_op <= now() and exists (
           select 1 from public.boekingen b join public.lesmomenten lm on lm.id = b.lesmoment_id
           where b.deelname_id = p.deelname_id and (lm.status <> 'gepland' or privaat.bezet(lm.id) >= lm.max_deelnemers)) then
        update public.boekingen set status = 'vervallen', gewijzigd_op = now() where deelname_id = p.deelname_id;
        update public.cursusdeelnames set status = 'vervallen' where id = p.deelname_id;
        update public.betalingen set status = 'terug_te_betalen', afgehandeld_op = now() where id = p.id;
        return 'terug_te_betalen';
      end if;
      update public.cursusdeelnames set status = 'actief' where id = p.deelname_id;
      update public.boekingen set status = 'geboekt', gewijzigd_op = now() where deelname_id = p.deelname_id and status = 'wacht_op_betaling';
    else
      update public.boekingen set status = 'vervallen', gewijzigd_op = now() where deelname_id = p.deelname_id;
      update public.cursusdeelnames set status = 'vervallen' where id = p.deelname_id;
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

-- "Mijn lessen": een les uit een cursus is niet zelf af te zeggen of te verzetten.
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
        'id', c.id, 'naam', ks.naam, 'doelgroep', ks.doelgroep, 'strippen_totaal', c.strippen_totaal, 'saldo', privaat.saldo(c.id),
        'gekocht_op', c.gekocht_op, 'geldig_tot', c.geldig_tot, 'verlopen', c.geldig_tot < now())
        order by c.geldig_tot)
      from public.strippenkaarten c join public.kaartsoorten ks on ks.id = c.kaartsoort_id
      where c.klant_id = k.id and c.status = 'actief'), '[]'::jsonb),
    'boekingen', coalesce((select jsonb_agg(jsonb_build_object(
        'id', b.id, 'lesmoment_id', m.id, 'les', s.naam, 'doelgroep', s.doelgroep, 'prijs_cent', s.prijs_cent,
        'begint_op', m.begint_op, 'duur_minuten', s.duur_minuten,
        'status', b.status, 'betaalwijze', b.betaalwijze,
        'kosteloos_tot', m.begint_op - make_interval(hours => v_uren),
        'kan_kosteloos', b.betaalwijze <> 'cursus' and b.status = 'geboekt' and now() <= m.begint_op - make_interval(hours => v_uren),
        'kan_afzeggen', b.betaalwijze <> 'cursus' and b.status = 'geboekt' and m.begint_op > now())
        order by m.begint_op)
      from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id join public.lessoorten s on s.id = m.lessoort_id
      where b.klant_id = k.id and b.status not in ('wacht_op_betaling', 'vervallen')), '[]'::jsonb));
end $$;

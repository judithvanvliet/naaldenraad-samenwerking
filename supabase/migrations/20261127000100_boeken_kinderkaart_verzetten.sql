-- Boeken en betalen, na de antwoorden van Judith (27-11-2026):
-- 1. De Kids Studio krijgt een eigen strippenkaart. Een kaart hoort bij een doelgroep en geldt alleen voor lessen
--    van die doelgroep.
-- 2. Een losse les die op tijd wordt afgezegd, geeft geen geld terug. De cursist mag de les wel kosteloos verzetten
--    naar een ander moment met dezelfde prijs.

alter table public.kaartsoorten
  add column doelgroep text not null default 'volwassenen' check (doelgroep in ('volwassenen', 'kinderen'));
alter table public.lessoorten drop constraint kinderles_geen_strip;

-- Boekt met een strip. Kiest de kaart van de juiste doelgroep die het eerst verloopt.
create or replace function privaat.boek_strip(p_klant uuid, p_lesmoment uuid, p_reden text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten; s public.lessoorten; v_kaart uuid; v_boeking uuid;
begin
  m := privaat.lesmoment_boekbaar(p_lesmoment, p_klant);
  select * into s from public.lessoorten where id = m.lessoort_id;
  if not s.strip_geldig then perform privaat.boek_fout('strip_niet_geldig', 'Voor deze les kun je geen strip gebruiken.'); end if;
  select k.id into v_kaart
    from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id
    where k.klant_id = p_klant and k.status = 'actief' and ks.doelgroep = s.doelgroep
      and k.geldig_tot >= m.begint_op and privaat.saldo(k.id) > 0
    order by k.geldig_tot, k.gekocht_op
    limit 1
    for update of k;
  if v_kaart is null then
    if exists (select 1 from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id
               where k.klant_id = p_klant and k.status = 'actief' and ks.doelgroep = s.doelgroep
               and k.geldig_tot < m.begint_op and privaat.saldo(k.id) > 0) then
      perform privaat.boek_fout('kaart_verlopen_op_lesdag', 'Je strippenkaart is op de dag van deze les niet meer geldig.');
    end if;
    if exists (select 1 from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id
               where k.klant_id = p_klant and k.status = 'actief' and ks.doelgroep <> s.doelgroep
               and k.geldig_tot >= m.begint_op and privaat.saldo(k.id) > 0) then
      perform privaat.boek_fout('strip_niet_geldig', 'Je strippenkaart geldt niet voor deze les.');
    end if;
    perform privaat.boek_fout('geen_strippen', 'Je hebt geen strippen meer.');
  end if;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, kaart_id, status)
    values (m.id, p_klant, 'strip', v_kaart, 'geboekt') returning id into v_boeking;
  insert into public.kaartmutaties (kaart_id, boeking_id, aantal, reden) values (v_kaart, v_boeking, -1, 'geboekt');
  return v_boeking;
end $$;

-- Zegt een boeking af. Op tijd met een strip: strip terug. Een losse les geeft geen geld terug, ook niet op tijd;
-- die kan wel verzet worden (zie verzet_boeking). Te laat: de strip of het lesgeld is weg. Geeft terug of het op tijd was.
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
    end if;
  else
    update public.boekingen set status = 'te_laat_afgezegd', gewijzigd_op = now() where id = b.id;
  end if;
  return v_op_tijd;
end $$;
revoke execute on function privaat.boek_strip(uuid, uuid, text) from public;
revoke execute on function privaat.zeg_af(uuid, uuid, text) from public;

-- De kaarten in het aanbod krijgen hun doelgroep mee.
create or replace function public.boek_aanbod()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'proefmodus', privaat.proefmodus(),
    'afzegtermijn_uren', (select afzegtermijn_uren from public.boek_instellingen),
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'naam', k.naam, 'doelgroep', k.doelgroep, 'strippen', k.strippen, 'prijs_cent', k.prijs_cent,
        'geldig_maanden', k.geldig_maanden)
        order by k.doelgroep desc, k.strippen) from public.kaartsoorten k where k.zichtbaar), '[]'::jsonb),
    'agenda', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'begint_op', m.begint_op, 'les', s.naam, 'doelgroep', s.doelgroep, 'strip_geldig', s.strip_geldig,
        'prijs_cent', s.prijs_cent, 'duur_minuten', s.duur_minuten, 'status', m.status,
        'vrij', greatest(m.max_deelnemers - privaat.bezet(m.id), 0), 'plekken', m.max_deelnemers)
        order by m.begint_op)
      from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
      where s.zichtbaar and m.begint_op > now() and m.begint_op < now() + interval '10 weeks'), '[]'::jsonb));
$$;

-- "Mijn lessen": kaarten met doelgroep, boekingen met doelgroep en prijs (nodig om te kiezen waarheen je verzet).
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
        'kan_kosteloos', b.status = 'geboekt' and now() <= m.begint_op - make_interval(hours => v_uren),
        'kan_afzeggen', b.status = 'geboekt' and m.begint_op > now())
        order by m.begint_op)
      from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id join public.lessoorten s on s.id = m.lessoort_id
      where b.klant_id = k.id and b.status not in ('wacht_op_betaling', 'vervallen')), '[]'::jsonb));
end $$;

-- Verzetten kan alleen kosteloos, dus tot de afzegtermijn. Met een strip: strip terug en opnieuw boeken.
-- Een losse les: de betaling verhuist mee naar een les met dezelfde prijs en doelgroep.
-- Alles gebeurt in één keer: lukt het boeken niet, dan blijft de oude boeking staan.
create or replace function public.verzet_boeking(p_code uuid, p_boeking uuid, p_nieuw_lesmoment uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; b public.boekingen; m_nieuw public.lesmomenten; s_oud public.lessoorten; s_nieuw public.lessoorten; v_nieuw uuid;
begin
  k := privaat.klant_van_code(p_code);
  select * into b from public.boekingen where id = p_boeking and klant_id = k.id;
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze boeking bestaat niet.'); end if;
  if b.lesmoment_id = p_nieuw_lesmoment then perform privaat.boek_fout('zelfde_les', 'Kies een andere les.'); end if;
  if not privaat.zeg_af(k.id, b.id, 'verzet') then
    perform privaat.boek_fout('te_laat_om_te_verzetten', 'Verzetten kan tot 24 uur voor de les.');
  end if;
  if b.betaalwijze = 'strip' then
    v_nieuw := privaat.boek_strip(k.id, p_nieuw_lesmoment, 'geboekt');
  else
    m_nieuw := privaat.lesmoment_boekbaar(p_nieuw_lesmoment, k.id);
    select s.* into s_oud from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id where m.id = b.lesmoment_id;
    select * into s_nieuw from public.lessoorten where id = m_nieuw.lessoort_id;
    if s_nieuw.prijs_cent <> s_oud.prijs_cent or s_nieuw.doelgroep <> s_oud.doelgroep then
      perform privaat.boek_fout('andere_prijs', 'Verzetten kan alleen naar een les met dezelfde prijs.');
    end if;
    insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
      values (m_nieuw.id, k.id, 'los', 'geboekt') returning id into v_nieuw;
    update public.betalingen set boeking_id = v_nieuw where boeking_id = b.id and status = 'betaald';
  end if;
  return jsonb_build_object('boeking_id', v_nieuw);
end $$;

-- Terugdraaien van 20261210000100_kortingsacties (openingsacties).
-- Zet de vijf functies terug zoals ze waren vóór de kortingsacties (letterlijk overgenomen uit de migraties
-- 20261204000100_gratis_kinderlessen en 20261202000100_mollie_betalingen), en haalt tabellen en kolommen weg.
-- Stopt als er al een kortingscode is uitgegeven of een betaling met korting bestaat: dan zou een klant een code
-- of zijn korting kwijtraken. Overleg in dat geval eerst met John.
-- De actiekaarten van drie lessen blijven als kaartsoort bestaan (er kan een strippenkaart aan hangen), maar worden
-- onzichtbaar, zodat ze na het weghalen van alleen_bij_actie niet als gewone kaart te koop staan.
begin;

do $$
begin
  if exists (select 1 from public.kortingscodes) or exists (select 1 from public.betalingen where korting_cent > 0) then
    raise exception 'Er zijn al kortingscodes of betalingen met korting. Niet terugdraaien zonder overleg.';
  end if;
end $$;

drop trigger if exists korting_bij_betaling on public.betalingen;
drop function if exists privaat.korting_bij_betaling();
drop function if exists public.boek_losse_les(uuid, text, text, text);

-- boek_losse_les uit 20261204000100_gratis_kinderlessen.sql
create or replace function public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; m public.lesmomenten; s public.lessoorten; v_boeking uuid; v_betaling uuid; v_min integer;
begin
  -- Eerst de les bekijken: een gratis les maakt geen klant en geen betaling aan.
  select s2.* into s from public.lesmomenten m2 join public.lessoorten s2 on s2.id = m2.lessoort_id where m2.id = p_lesmoment;
  if found and s.prijs_cent = 0 then
    perform privaat.boek_fout('alleen_met_account', 'Voor deze gratis les meld je je kind aan met je account.');
  end if;
  k := privaat.klant_voor(p_voornaam, p_email);
  perform privaat.grens_open_betalingen(k.id);
  m := privaat.lesmoment_boekbaar(p_lesmoment, k.id);
  select * into s from public.lessoorten where id = m.lessoort_id;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
    values (m.id, k.id, 'los', 'wacht_op_betaling') returning id into v_boeking;
  insert into public.betalingen (klant_id, soort, boeking_id, bedrag_cent, verloopt_op)
    values (k.id, 'losse_les', v_boeking, s.prijs_cent, now() + make_interval(mins => v_min)) returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $$;

-- koop_strippenkaart uit 20261202000100_mollie_betalingen.sql
create or replace function public.koop_strippenkaart(p_kaartsoort uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; ks public.kaartsoorten; v_kaart uuid; v_betaling uuid; v_min integer;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  perform privaat.grens_open_betalingen(k.id);
  select * into ks from public.kaartsoorten where id = p_kaartsoort and zichtbaar;
  if not found then perform privaat.boek_fout('kaart_onbekend', 'Deze strippenkaart bestaat niet.'); end if;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal)
    values (k.id, ks.id, ks.strippen) returning id into v_kaart;
  insert into public.betalingen (klant_id, soort, kaart_id, bedrag_cent, verloopt_op)
    values (k.id, 'strippenkaart', v_kaart, ks.prijs_cent, now() + make_interval(mins => v_min)) returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $$;

-- betaling_bekijken uit 20261202000100_mollie_betalingen.sql
create or replace function public.betaling_bekijken(p_betaling uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p public.betalingen; v jsonb; v_open boolean;
begin
  select * into p from public.betalingen where id = p_betaling;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  v_open := p.status = 'open' and p.verloopt_op > now();
  select jsonb_build_object(
    'id', p.id, 'soort', p.soort, 'bedrag_cent', p.bedrag_cent,
    'status', case when p.status = 'open' and not v_open then 'verlopen' else p.status end,
    'verloopt_op', p.verloopt_op,
    'checkout_url', case when v_open then p.checkout_url end,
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

-- betaling_verwerk_mollie uit 20261202000100_mollie_betalingen.sql
create or replace function public.betaling_verwerk_mollie(p_mollie_id text, p_uitkomst text, p_bedrag_cent integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.betalingen; v_status text; v_info jsonb; k public.klanten;
begin
  select * into p from public.betalingen where mollie_id = p_mollie_id for update;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  if p_bedrag_cent is distinct from p.bedrag_cent then
    perform privaat.boek_fout('bedrag_klopt_niet', 'Het bedrag bij Mollie klopt niet met de boeking.');
  end if;

  if p_uitkomst = 'teruggeboekt' then
    if p.status in ('betaald', 'betaald_na_verlopen') then
      update public.betalingen set status = 'teruggeboekt', afgehandeld_op = now() where id = p.id;
      v_status := 'teruggeboekt';
    else
      v_status := p.status;
    end if;
  else
    v_status := privaat.verwerk_betaling(p.id, p_uitkomst);
  end if;

  if p.status = 'open' and v_status = 'betaald' then
    select * into k from public.klanten where id = p.klant_id;
    v_info := public.betaling_bekijken(p.id);
    return jsonb_build_object('betaling_id', p.id, 'status', v_status, 'nieuw_betaald', true,
      'voornaam', k.voornaam, 'email', k.email, 'toegangscode', k.toegangscode,
      'soort', p.soort, 'omschrijving', v_info ->> 'omschrijving', 'les_begint_op', v_info -> 'les_begint_op',
      'aantal_lessen', v_info -> 'aantal_lessen', 'bedrag_cent', p.bedrag_cent);
  end if;
  return jsonb_build_object('betaling_id', p.id, 'status', v_status, 'nieuw_betaald', false);
end $$;

-- boek_aanbod uit 20261204000100_gratis_kinderlessen.sql
create or replace function public.boek_aanbod()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'proefmodus', privaat.proefmodus(),
    'afzegtermijn_uren', (select afzegtermijn_uren from public.boek_instellingen),
    'max_kinderen_per_les', (select max_kinderen_per_les from public.boek_instellingen),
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

do $$
declare f text;
begin
  foreach f in array array['boek_losse_les(uuid, text, text)', 'koop_strippenkaart(uuid, text, text)',
                           'betaling_verwerk_mollie(text, text, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

drop function if exists privaat.strip_korting_gebruikt(uuid);
drop function if exists privaat.nieuwe_code();
drop function if exists privaat.actie(text);

alter table public.betalingen
  drop constraint if exists betaling_kortingscode,
  drop constraint if exists korting_compleet,
  drop constraint if exists code_bij_tweede_les;
drop table if exists public.kortingscodes;
alter table public.betalingen
  drop column if exists kortingscode_id,
  drop column if exists korting_cent,
  drop column if exists korting;
drop table if exists public.kortingsacties;

update public.kaartsoorten set zichtbaar = false where alleen_bij_actie;
alter table public.kaartsoorten drop column if exists alleen_bij_actie;

delete from supabase_migrations.schema_migrations where version = '20261210000100';
commit;

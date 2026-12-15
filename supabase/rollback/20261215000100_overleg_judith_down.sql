-- Terugdraaien van 20261215000100_overleg_judith.
-- Zet de zes boekfuncties terug zoals ze na 20261210000100_kortingsacties waren, en haalt de nieuwe tabellen en functies weg.
-- Stopt als een eigen actie al bij een betaling is gebruikt: dan zou niet meer te zien zijn waarom iemand minder betaalde.
-- Let op: teksten die Judith in cursusteksten heeft aangepast gaan verloren. De site toont dan weer src/lib/cursusinfo.ts.
begin;

do $$
begin
  if exists (select 1 from public.betalingen where actie_id is not null) then
    raise exception 'Er zijn al betalingen met een eigen actie. Niet terugdraaien zonder overleg.';
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k public.klanten; m public.lesmomenten; s public.lessoorten; c public.kortingscodes; h public.betalingen;
  v_boeking uuid; v_betaling uuid; v_min integer; v_code text;
begin
  -- Eerst de les bekijken: een gratis les maakt geen klant en geen betaling aan (zoals in 20261204000100).
  select s2.* into s from public.lesmomenten m2 join public.lessoorten s2 on s2.id = m2.lessoort_id where m2.id = p_lesmoment;
  if found and s.prijs_cent = 0 then
    perform privaat.boek_fout('alleen_met_account', 'Voor deze gratis les meld je je kind aan met je account.');
  end if;
  k := privaat.klant_voor(p_voornaam, p_email);
  perform privaat.grens_open_betalingen(k.id);
  m := privaat.lesmoment_boekbaar(p_lesmoment, k.id);
  select * into s from public.lessoorten where id = m.lessoort_id;

  v_code := nullif(upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')), '');
  if v_code is not null then
    select * into c from public.kortingscodes where code = v_code for update;
    if not found then perform privaat.boek_fout('code_onbekend', 'Deze kortingscode kennen we niet. Kijk of je hem goed hebt overgenomen.'); end if;
    if c.geldig_tot <= now() then perform privaat.boek_fout('code_verlopen', 'Deze kortingscode is verlopen.'); end if;
    if c.gebruikt_door_betaling_id is not null then
      select * into h from public.betalingen where id = c.gebruikt_door_betaling_id;
      -- Een betaling die is blijven openstaan na de termijn sluiten we nu af; dan komt de code vrij.
      if h.status = 'open' and h.verloopt_op <= now() then
        perform privaat.verwerk_betaling(h.id, 'verlopen');
        select * into c from public.kortingscodes where id = c.id;
      end if;
      if c.gebruikt_door_betaling_id is not null then
        perform privaat.boek_fout('code_gebruikt', 'Deze kortingscode is al gebruikt.');
      end if;
    end if;
    if s.prijs_cent <= c.korting_cent then
      perform privaat.boek_fout('code_niet_bruikbaar', 'Deze kortingscode geldt niet voor deze les.');
    end if;
  end if;

  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
    values (m.id, k.id, 'los', 'wacht_op_betaling') returning id into v_boeking;
  insert into public.betalingen (klant_id, soort, boeking_id, bedrag_cent, korting, korting_cent, kortingscode_id, verloopt_op)
    values (k.id, 'losse_les', v_boeking, s.prijs_cent - coalesce(c.korting_cent, 0),
            case when c.id is not null then 'tweede_les' end, coalesce(c.korting_cent, 0), c.id,
            now() + make_interval(mins => v_min))
    returning id into v_betaling;
  if c.id is not null then
    update public.kortingscodes set gebruikt_door_betaling_id = v_betaling where id = c.id;
  end if;
  return jsonb_build_object('betaling_id', v_betaling);
end $function$;

CREATE OR REPLACE FUNCTION public.koop_strippenkaart(p_kaartsoort uuid, p_voornaam text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.klanten; ks public.kaartsoorten; a public.kortingsacties; v_kaart uuid; v_betaling uuid; v_min integer;
        v_korting integer := 0;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  perform privaat.grens_open_betalingen(k.id);
  select * into ks from public.kaartsoorten where id = p_kaartsoort and zichtbaar
    and (not alleen_bij_actie or (privaat.actie('kaart_drie')).id is not null);
  if not found then perform privaat.boek_fout('kaart_onbekend', 'Deze strippenkaart bestaat niet.'); end if;
  if not ks.alleen_bij_actie then
    a := privaat.actie('strip_procent');
    if a.id is not null and not privaat.strip_korting_gebruikt(k.id) then
      v_korting := round(ks.prijs_cent * a.procent / 100.0)::integer;
    end if;
  end if;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal)
    values (k.id, ks.id, ks.strippen) returning id into v_kaart;
  insert into public.betalingen (klant_id, soort, kaart_id, bedrag_cent, korting, korting_cent, verloopt_op)
    values (k.id, 'strippenkaart', v_kaart, ks.prijs_cent - v_korting,
            case when v_korting > 0 then 'strip_procent' end, v_korting, now() + make_interval(mins => v_min))
    returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $function$;

CREATE OR REPLACE FUNCTION public.boek_cursus(p_cursus uuid, p_voornaam text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.klanten; c public.cursussen; v_deelname uuid; v_betaling uuid; v_min integer;
begin
  k := privaat.klant_voor(p_voornaam, p_email);
  perform privaat.grens_open_betalingen(k.id);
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
end $function$;

CREATE OR REPLACE FUNCTION public.betaling_bekijken(p_betaling uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.betalingen; v jsonb; v_open boolean; v_oms text; c public.kortingscodes;
begin
  select * into p from public.betalingen where id = p_betaling;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  v_open := p.status = 'open' and p.verloopt_op > now();
  v_oms := case p.soort
      when 'losse_les' then (select s.naam from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id
                             join public.lessoorten s on s.id = m.lessoort_id where b.id = p.boeking_id)
      when 'cursus' then (select c2.naam from public.cursusdeelnames d join public.cursussen c2 on c2.id = d.cursus_id where d.id = p.deelname_id)
      else (select ks.naam from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id where k.id = p.kaart_id) end;
  if p.korting is not null then
    v_oms := v_oms || ' (openingskorting ' || replace(to_char(p.korting_cent / 100.0, 'FM999990.00'), '.', ',') || ' euro)';
  end if;
  if p.status = 'betaald' then
    select * into c from public.kortingscodes where bron_betaling_id = p.id;
  end if;
  select jsonb_build_object(
    'id', p.id, 'soort', p.soort, 'bedrag_cent', p.bedrag_cent,
    'korting', p.korting, 'korting_cent', p.korting_cent,
    'status', case when p.status = 'open' and not v_open then 'verlopen' else p.status end,
    'verloopt_op', p.verloopt_op,
    'checkout_url', case when v_open then p.checkout_url end,
    'omschrijving', v_oms,
    'les_begint_op', case p.soort
      when 'cursus' then (select min(m.begint_op) from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id where b.deelname_id = p.deelname_id)
      else (select m.begint_op from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id where b.id = p.boeking_id) end,
    'aantal_lessen', case when p.soort = 'cursus' then (select count(*) from public.boekingen b where b.deelname_id = p.deelname_id) end,
    -- De code voor een volgende losse les, alleen na een geslaagde betaling.
    'kortingscode', case when c.id is not null then jsonb_build_object(
      'code', c.code, 'korting_cent', c.korting_cent, 'geldig_tot', c.geldig_tot) end,
    'proefmodus', privaat.proefmodus(),
    'toegangscode', case when privaat.proefmodus() and p.status = 'betaald'
                         then (select k.toegangscode from public.klanten k where k.id = p.klant_id) end
  ) into v;
  return v;
end $function$;

CREATE OR REPLACE FUNCTION privaat.korting_bij_betaling()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.kortingsacties;
begin
  if old.status <> 'open' or new.status = 'open' then return new; end if;
  if new.status = 'betaald' then
    if new.soort = 'losse_les' and new.korting is null and new.bedrag_cent > 0 then
      a := privaat.actie('tweede_les');
      if a.id is not null then
        insert into public.kortingscodes (code, bron_betaling_id, korting_cent, geldig_tot)
          values (privaat.nieuwe_code(), new.id, a.korting_cent, now() + make_interval(days => a.code_geldig_dagen))
          on conflict (bron_betaling_id) do nothing;
      end if;
    end if;
  elsif new.kortingscode_id is not null then
    -- Mislukt, afgebroken, verlopen of te laat betaald: de les gaat niet door, de code mag opnieuw.
    update public.kortingscodes set gebruikt_door_betaling_id = null
      where id = new.kortingscode_id and gebruikt_door_betaling_id = new.id;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.boek_aanbod()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'proefmodus', privaat.proefmodus(),
    'afzegtermijn_uren', (select afzegtermijn_uren from public.boek_instellingen),
    'max_kinderen_per_les', (select max_kinderen_per_les from public.boek_instellingen),
    'acties', jsonb_build_object(
      'kaart_drie', (select jsonb_build_object('tot', a.tot) from privaat.actie('kaart_drie') a where a.id is not null),
      'strip_procent', (select jsonb_build_object('tot', a.tot, 'procent', a.procent) from privaat.actie('strip_procent') a where a.id is not null),
      'tweede_les', (select jsonb_build_object('tot', a.tot, 'korting_cent', a.korting_cent) from privaat.actie('tweede_les') a where a.id is not null)),
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object(
        'id', k.id, 'naam', k.naam, 'doelgroep', k.doelgroep, 'strippen', k.strippen, 'prijs_cent', k.prijs_cent,
        'geldig_maanden', k.geldig_maanden, 'actie', k.alleen_bij_actie)
        order by k.doelgroep desc, k.strippen) from public.kaartsoorten k
        where k.zichtbaar and (not k.alleen_bij_actie or (privaat.actie('kaart_drie')).id is not null)), '[]'::jsonb),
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
$function$;

alter table public.betalingen drop constraint actie_bij_eigen_actie, drop constraint betalingen_korting_check, drop column actie_id;
alter table public.betalingen add constraint betalingen_korting_check check (korting in ('strip_procent', 'tweede_les'));
drop function privaat.eigen_actie(text, integer);
drop table public.eigen_acties;
drop table public.cursusteksten;
drop function public.beheer_cursussen();
drop function public.beheer_cursus_opslaan(uuid, text, text, integer, integer);
drop function public.beheer_les_mail_klaarzetten(uuid, text);
drop function public.beheer_mail_afzenders();
drop function public.beheer_klantkaart(text);
delete from supabase_migrations.schema_migrations where version = '20261215000100';

commit;

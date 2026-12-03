-- Terugdraaien van migratie 20261204000100_gratis_kinderlessen. Staat bewust buiten supabase/migrations.
-- Alleen uitvoeren na akkoord van John.
--
-- Gevolgen:
--  * Ouders kunnen geen kinderen meer aanmelden voor een gratis les. De site toont dan nog wel de knop
--    "Kinderen aanmelden", maar die geeft een foutmelding. Zet dus ook de vorige versie van de site terug.
--  * Lessoorten met prijs 0 gaan uit het zicht. Anders zou zo'n les via de betaalroute lopen, met een
--    Mollie-betaling van € 0. Ze terug in het zicht zetten kan pas als er een prijs op staat.
--
-- Het script stopt zonder iets te wijzigen als er al een gratis aanmelding in de database staat, ook als die is
-- afgezegd. Die rijen passen niet in het oude model, en verwijderen gebeurt niet stilzwijgend. Beslis eerst wat
-- ermee moet (de ouders laten weten, de lijst bewaren), verwijder ze dan apart en draai dit script daarna opnieuw.
begin;

do $$
declare n integer;
begin
  select count(*) into n from public.boekingen where betaalwijze = 'gratis' or kind_id is not null;
  if n > 0 then
    raise exception 'Gestopt: er staan % gratis aanmelding(en) in public.boekingen. Er is niets gewijzigd.', n;
  end if;
end $$;

-- Gratis lessen uit het zicht, zodat ze niet via de betaalroute te boeken zijn.
update public.lessoorten set zichtbaar = false where prijs_cent = 0 and zichtbaar;

-- Nieuwe functies en trigger weg.
drop trigger if exists kind_weg_aanmeldingen_af on public.kinderen;
drop function if exists privaat.kind_weg_aanmeldingen_af();
drop function if exists public.boek_gratis_kinderen(uuid, uuid[]);
drop function if exists public.mijn_kinderaanmeldingen();
drop function if exists public.zeg_kinderaanmelding_af(uuid);
drop function if exists privaat.klant_van_account();

-- boek_losse_les terug naar de versie van 20261202000100_mollie_betalingen.
create or replace function public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; m public.lesmomenten; s public.lessoorten; v_boeking uuid; v_betaling uuid; v_min integer;
begin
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

-- privaat.zeg_af terug naar de versie van 20261127000200_boeken_cursus.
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

-- boek_aanbod terug naar de versie van 20261127000200_boeken_cursus (zonder max_kinderen_per_les).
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

-- beheer_rooster terug naar de versie van 20261126000100_boeken (zonder kind, ouder en telefoon).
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

-- Datamodel terug.
drop index if exists public.boekingen_een_per_kind;
drop index if exists public.boekingen_een_per_klant;
create unique index boekingen_een_per_klant on public.boekingen (lesmoment_id, klant_id)
  where status in ('wacht_op_betaling', 'geboekt');
alter table public.boekingen drop constraint if exists kind_alleen_bij_gratis;
alter table public.boekingen drop constraint boekingen_betaalwijze_check;
alter table public.boekingen add constraint boekingen_betaalwijze_check check (betaalwijze in ('strip', 'los', 'cursus'));
drop index if exists public.boekingen_kind;
alter table public.boekingen drop column if exists kind_id;
alter table public.boek_instellingen drop column if exists max_kinderen_per_les;

delete from supabase_migrations.schema_migrations where version = '20261204000100';
commit;

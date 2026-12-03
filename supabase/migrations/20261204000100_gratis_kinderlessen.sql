-- Gratis kinderlessen via het ouderaccount (besluit John 3 december: twee gratis proefworkshops op 23 december).
-- Uitgangspunten:
--  * Een les voor kinderen met prijs 0 is alleen te boeken met een ouderaccount met bevestigd e-mailadres.
--    Er komt geen betaling en geen Mollie aan te pas. De betaalde route (boek_losse_les) weigert zo'n les.
--  * Er wordt per kind geboekt: één boeking per kind per les. Een ouder meldt hooguit
--    boek_instellingen.max_kinderen_per_les kinderen per les aan (keuze Judith 2 december: twee).
--  * Alles of niets: zijn er niet genoeg plekken voor alle gekozen kinderen, dan wordt niemand aangemeld.
--  * Het account wordt gekoppeld aan een klant (boekenmodel) via het e-mailadres van het account.
--  * Wordt een kind verwijderd (door de ouder of bij het opruimen van een account), dan vervallen de aanmeldingen
--    voor lessen die nog moeten komen en blijft van eerdere boekingen alleen de klant over.

-- ---------------------------------------------------------------------------------------------
-- Datamodel
-- ---------------------------------------------------------------------------------------------
alter table public.boek_instellingen
  add column max_kinderen_per_les integer not null default 2 check (max_kinderen_per_les between 1 and 6);
comment on column public.boek_instellingen.max_kinderen_per_les is
  'Hoeveel kinderen één ouder per gratis kinderles mag aanmelden (keuze Judith 2-12: twee).';

alter table public.boekingen add column kind_id uuid references public.kinderen (id) on delete set null;
create index boekingen_kind on public.boekingen (kind_id) where kind_id is not null;

alter table public.boekingen drop constraint boekingen_betaalwijze_check;
alter table public.boekingen add constraint boekingen_betaalwijze_check
  check (betaalwijze in ('strip', 'los', 'cursus', 'gratis'));
-- Een kind hoort alleen bij een gratis boeking. (Na het verwijderen van een kind is kind_id leeg.)
alter table public.boekingen add constraint kind_alleen_bij_gratis check (kind_id is null or betaalwijze = 'gratis');

-- Eén lopende boeking per persoon per lesmoment geldt niet meer voor gratis kinderboekingen: daar telt het kind.
drop index public.boekingen_een_per_klant;
create unique index boekingen_een_per_klant on public.boekingen (lesmoment_id, klant_id)
  where status in ('wacht_op_betaling', 'geboekt') and betaalwijze <> 'gratis';
create unique index boekingen_een_per_kind on public.boekingen (lesmoment_id, kind_id)
  where status in ('wacht_op_betaling', 'geboekt') and kind_id is not null;

-- ---------------------------------------------------------------------------------------------
-- Hulpfunctie: de klant die bij het ingelogde ouderaccount hoort
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.klant_van_account()
returns public.klanten language plpgsql security definer set search_path = '' as $$
declare v_email text; v_bevestigd timestamptz; p public.profielen;
begin
  if auth.uid() is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_bevestigd from auth.users u where u.id = auth.uid();
  if v_email is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  if v_bevestigd is null then
    perform privaat.boek_fout('account_niet_bevestigd', 'Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.');
  end if;
  select * into p from public.profielen where id = auth.uid();
  if not found then perform privaat.boek_fout('geen_ouderaccount', 'Met dit account kun je geen kinderen aanmelden.'); end if;
  return privaat.klant_voor(p.voornaam, v_email);
end $$;
revoke execute on function privaat.klant_van_account() from public;

-- ---------------------------------------------------------------------------------------------
-- Aanmelden, overzicht en afzeggen voor de ouder
-- ---------------------------------------------------------------------------------------------
create or replace function public.boek_gratis_kinderen(p_lesmoment uuid, p_kinderen uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.klanten; m public.lesmomenten; s public.lessoorten; v_max integer; v_al integer; v_n integer; v_kind uuid;
begin
  k := privaat.klant_van_account();
  v_n := coalesce(cardinality(p_kinderen), 0);
  if v_n = 0 then perform privaat.boek_fout('geen_kind', 'Kies minstens één kind.'); end if;
  if (select count(distinct x) from unnest(p_kinderen) x) <> v_n then
    perform privaat.boek_fout('kind_dubbel', 'Je hebt een kind twee keer gekozen.');
  end if;
  if exists (select 1 from unnest(p_kinderen) x
             where not exists (select 1 from public.kinderen c where c.id = x and c.ouder_id = auth.uid())) then
    perform privaat.boek_fout('kind_onbekend', 'Je kunt alleen je eigen kinderen aanmelden.');
  end if;

  -- Rijvergrendeling: twee ouders die tegelijk de laatste plekken willen, komen na elkaar aan de beurt.
  select * into m from public.lesmomenten where id = p_lesmoment for update;
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet.'); end if;
  select * into s from public.lessoorten where id = m.lessoort_id;
  if s.prijs_cent <> 0 or s.doelgroep <> 'kinderen' then
    perform privaat.boek_fout('niet_gratis', 'Deze les boek je via de agenda.');
  end if;
  if m.cursus_id is not null then perform privaat.boek_fout('alleen_als_cursus', 'Deze les hoort bij een cursus en boek je als geheel.'); end if;
  if m.status <> 'gepland' then perform privaat.boek_fout('les_afgezegd', 'Deze les gaat niet door.'); end if;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;

  if exists (select 1 from public.boekingen b where b.lesmoment_id = m.id and b.status = 'geboekt'
             and b.kind_id = any (p_kinderen)) then
    perform privaat.boek_fout('al_geboekt', 'Een van deze kinderen staat al bij deze les.');
  end if;
  select max_kinderen_per_les into v_max from public.boek_instellingen;
  select count(*) into v_al from public.boekingen b
    where b.lesmoment_id = m.id and b.klant_id = k.id and b.betaalwijze = 'gratis' and b.status = 'geboekt';
  if v_al + v_n > v_max then
    perform privaat.boek_fout('te_veel_kinderen',
      format('Je kunt hooguit %s kinderen per les aanmelden. Wil je er meer aanmelden, neem dan contact op.', v_max));
  end if;
  if privaat.bezet(m.id) >= m.max_deelnemers then perform privaat.boek_fout('les_vol', 'Deze les is vol.'); end if;
  if privaat.bezet(m.id) + v_n > m.max_deelnemers then
    perform privaat.boek_fout('niet_genoeg_plek', 'Er zijn niet genoeg plekken meer vrij voor iedereen die je wilt aanmelden.');
  end if;

  foreach v_kind in array p_kinderen loop
    insert into public.boekingen (lesmoment_id, klant_id, kind_id, betaalwijze, status)
      values (m.id, k.id, v_kind, 'gratis', 'geboekt');
  end loop;
  return jsonb_build_object('geboekt', v_n);
end $$;

create or replace function public.mijn_kinderaanmeldingen()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'boeking_id', b.id, 'lesmoment_id', m.id, 'les', s.naam, 'begint_op', m.begint_op,
      'duur_minuten', s.duur_minuten, 'kind', c.voornaam, 'kind_id', c.id, 'les_status', m.status)
      order by m.begint_op, c.voornaam)
    from public.boekingen b
    join public.kinderen c on c.id = b.kind_id
    join public.lesmomenten m on m.id = b.lesmoment_id
    join public.lessoorten s on s.id = m.lessoort_id
    where c.ouder_id = auth.uid() and b.status = 'geboekt' and m.begint_op > now() - interval '1 day'), '[]'::jsonb);
end $$;

-- Afzeggen door de ouder. Een gratis aanmelding kost niets, dus afzeggen kan tot de les begint.
create or replace function public.zeg_kinderaanmelding_af(p_boeking uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare b public.boekingen; m public.lesmomenten;
begin
  if auth.uid() is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  select bk.* into b from public.boekingen bk join public.kinderen c on c.id = bk.kind_id
    where bk.id = p_boeking and c.ouder_id = auth.uid() for update of bk;
  if not found then perform privaat.boek_fout('boeking_onbekend', 'Deze aanmelding bestaat niet.'); end if;
  if b.status <> 'geboekt' then perform privaat.boek_fout('niet_af_te_zeggen', 'Deze aanmelding kun je niet meer afzeggen.'); end if;
  select * into m from public.lesmomenten where id = b.lesmoment_id;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
  update public.boekingen set status = 'afgezegd', gewijzigd_op = now() where id = b.id;
end $$;

-- ---------------------------------------------------------------------------------------------
-- Bestaande routes: een gratis les nooit via betalen, strip of verzetten
-- ---------------------------------------------------------------------------------------------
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

-- Afzeggen via de link (zeg_boeking_af en verzet_boeking): een gratis kinderaanmelding verzet je niet.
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
  if b.betaalwijze = 'gratis' and p_reden = 'verzet' then
    perform privaat.boek_fout('gratis_niet_verzetten', 'Een gratis aanmelding kun je afzeggen, niet verzetten.');
  end if;
  select * into m from public.lesmomenten where id = b.lesmoment_id;
  if m.begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Deze les is al begonnen of voorbij.'); end if;
  select afzegtermijn_uren into v_uren from public.boek_instellingen;
  -- De grens ligt een vast aantal uren voor de lestijd. Precies op de grens telt nog als op tijd.
  -- Een gratis aanmelding kost niets: afzeggen telt altijd als op tijd.
  v_op_tijd := b.betaalwijze = 'gratis' or now() <= m.begint_op - make_interval(hours => v_uren);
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

-- Wordt een kind verwijderd, dan vervallen de aanmeldingen voor lessen die nog komen.
create or replace function privaat.kind_weg_aanmeldingen_af()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.boekingen b set status = 'afgezegd', gewijzigd_op = now()
    from public.lesmomenten m
    where m.id = b.lesmoment_id and b.kind_id = old.id and b.status = 'geboekt' and m.begint_op > now();
  return old;
end $$;
revoke execute on function privaat.kind_weg_aanmeldingen_af() from public;
create trigger kind_weg_aanmeldingen_af before delete on public.kinderen
  for each row execute function privaat.kind_weg_aanmeldingen_af();

-- ---------------------------------------------------------------------------------------------
-- Aanbod en rooster
-- ---------------------------------------------------------------------------------------------
-- Het aanbod geeft ook het maximum aantal kinderen per les mee, zodat de site het kan tonen.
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

-- In het rooster staat bij een kinderaanmelding de voornaam van het kind, met de ouder en het telefoonnummer erbij.
create or replace function public.beheer_rooster()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', m.id, 'les', s.naam, 'begint_op', m.begint_op, 'status', m.status, 'plekken', m.max_deelnemers,
      'bezet', privaat.bezet(m.id),
      'deelnemers', coalesce((select jsonb_agg(jsonb_build_object(
          'boeking_id', b.id, 'voornaam', coalesce(c.voornaam, k.voornaam), 'email', k.email, 'status', b.status,
          'betaalwijze', b.betaalwijze,
          'ouder', case when b.betaalwijze = 'gratis' then coalesce(p.voornaam || ' ' || p.achternaam, k.voornaam) end,
          'telefoon', case when b.betaalwijze = 'gratis' then p.telefoon end)
          order by b.aangemaakt_op)
        from public.boekingen b
        join public.klanten k on k.id = b.klant_id
        left join public.kinderen c on c.id = b.kind_id
        left join public.profielen p on p.id = c.ouder_id
        where b.lesmoment_id = m.id and b.status in ('geboekt', 'te_laat_afgezegd', 'niet_gekomen')), '[]'::jsonb))
      order by m.begint_op)
    from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
    where m.begint_op > now() - interval '2 days' and m.begint_op < now() + interval '10 weeks'), '[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Rechten: de nieuwe functies alleen voor ingelogde gebruikers
-- ---------------------------------------------------------------------------------------------
revoke execute on function public.boek_gratis_kinderen(uuid, uuid[]), public.mijn_kinderaanmeldingen(),
  public.zeg_kinderaanmelding_af(uuid) from public, anon;
grant execute on function public.boek_gratis_kinderen(uuid, uuid[]), public.mijn_kinderaanmeldingen(),
  public.zeg_kinderaanmelding_af(uuid) to authenticated;

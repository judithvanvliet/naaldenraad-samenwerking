-- Drie openingsacties van Judith (antwoord v-korting, 2-12; keuzes John 10-12).
--  1. kaart_drie: tijdelijk een strippenkaart van drie lessen, voor volwassenen en voor kinderen. Die kaarten staan
--     als gewone kaartsoort in de database met `alleen_bij_actie`, en zijn alleen te zien en te kopen als de actie aan is.
--  2. strip_procent: een percentage korting op een gewone strippenkaart naar keuze, één keer per e-mailadres.
--     Niet op de actiekaart van drie lessen, want die heeft al een actieprijs.
--  3. tweede_les: wie een losse les betaalt (zonder code), krijgt een kortingscode voor één volgende losse les.
--     Zelf gebruiken of doorgeven aan een vriend(in) mag allebei. Een les met code levert geen nieuwe code op.
-- Judith zet elke actie in haar beheer aan of uit, met een laatste dag als ze dat wil. Alles staat standaard uit.
-- Een uitgegeven code blijft geldig tot zijn eigen einddatum, ook als de actie daarna uitgaat.
-- Het bedrag blijft altijd van de database: de browser stuurt alleen de code mee.

-- ---------------------------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------------------------
create table public.kortingsacties (
  id text primary key check (id in ('kaart_drie', 'strip_procent', 'tweede_les')),
  aan boolean not null default false,
  tot date,
  procent integer check (procent between 1 and 90),
  korting_cent integer check (korting_cent between 100 and 100000),
  code_geldig_dagen integer check (code_geldig_dagen between 7 and 365),
  bijgewerkt_op timestamptz not null default now(),
  constraint procent_bij_strip check ((id = 'strip_procent') = (procent is not null)),
  constraint bedrag_bij_tweede_les check ((id = 'tweede_les') = (korting_cent is not null and code_geldig_dagen is not null))
);
comment on column public.kortingsacties.tot is 'Laatste dag van de actie (Nederlandse tijd). Leeg: tot Judith hem uitzet.';
insert into public.kortingsacties (id, procent, korting_cent, code_geldig_dagen) values
  ('kaart_drie', null, null, null),
  ('strip_procent', 15, null, null),
  ('tweede_les', null, 1500, 90);

alter table public.kaartsoorten add column alleen_bij_actie boolean not null default false;
comment on column public.kaartsoorten.alleen_bij_actie is 'Kaart van de actie kaart_drie: alleen te zien en te kopen als die actie loopt.';

alter table public.betalingen
  add column korting text check (korting in ('strip_procent', 'tweede_les')),
  add column korting_cent integer not null default 0 check (korting_cent >= 0),
  add column kortingscode_id uuid,
  add constraint korting_compleet check ((korting is null) = (korting_cent = 0)),
  add constraint code_bij_tweede_les check ((korting = 'tweede_les') = (kortingscode_id is not null));

create table public.kortingscodes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  bron_betaling_id uuid not null unique references public.betalingen (id),
  korting_cent integer not null check (korting_cent between 100 and 100000),
  geldig_tot timestamptz not null,
  -- De betaling die de code nu gebruikt. Mislukt of verloopt die, dan komt de code weer vrij.
  gebruikt_door_betaling_id uuid unique references public.betalingen (id),
  aangemaakt_op timestamptz not null default now()
);
alter table public.betalingen
  add constraint betaling_kortingscode foreign key (kortingscode_id) references public.kortingscodes (id);

-- Rechten: beheerders lezen beide tabellen en zetten acties aan of uit. Bezoekers komen er alleen via functies bij.
alter table public.kortingsacties enable row level security;
alter table public.kortingscodes enable row level security;
revoke all on table public.kortingsacties, public.kortingscodes from anon, authenticated;
grant select on table public.kortingsacties, public.kortingscodes to authenticated;
grant update (aan, tot, procent, korting_cent, code_geldig_dagen) on table public.kortingsacties to authenticated;
create policy "Beheerders lezen kortingsacties" on public.kortingsacties for select to authenticated
  using ((select privaat.is_beheerder()));
create policy "Beheerders wijzigen kortingsacties" on public.kortingsacties for update to authenticated
  using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()));
create policy "Beheerders lezen kortingscodes" on public.kortingscodes for select to authenticated
  using ((select privaat.is_beheerder()));
create trigger kortingsacties_bijgewerkt before update on public.kortingsacties
  for each row execute function privaat.zet_bijgewerkt_op();

-- ---------------------------------------------------------------------------------------------
-- Hulpfuncties
-- ---------------------------------------------------------------------------------------------
-- De actie als hij nu loopt, anders null.
create or replace function privaat.actie(p_id text)
returns public.kortingsacties language sql stable security definer set search_path = '' as $$
  select a.* from public.kortingsacties a
  where a.id = p_id and a.aan and (a.tot is null or a.tot >= (now() at time zone 'Europe/Amsterdam')::date);
$$;
revoke execute on function privaat.actie(text) from public;

-- Acht tekens zonder letters en cijfers die op elkaar lijken (geen I, O, 0, 1). Willekeur uit gen_random_uuid.
create or replace function privaat.nieuwe_code()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_tekens constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v_b bytea; v_code text;
begin
  loop
    v_b := uuid_send(gen_random_uuid());
    v_code := '';
    -- Bytes 0 tot 5 en 10, 11 zijn volledig willekeurig (de versiebits zitten in 6 en 8).
    for i in 0..7 loop
      v_code := v_code || substr(v_tekens, 1 + get_byte(v_b, case when i < 6 then i else i + 4 end) % 32, 1);
    end loop;
    exit when not exists (select 1 from public.kortingscodes where code = v_code);
  end loop;
  return v_code;
end $$;
revoke execute on function privaat.nieuwe_code() from public;

-- Heeft deze klant de eenmalige strippenkaartkorting al gebruikt (of staat er een betaling mee open)?
create or replace function privaat.strip_korting_gebruikt(p_klant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.betalingen p
                 where p.klant_id = p_klant and p.korting = 'strip_procent'
                   and (p.status in ('betaald', 'betaald_na_verlopen') or (p.status = 'open' and p.verloopt_op > now())));
$$;
revoke execute on function privaat.strip_korting_gebruikt(uuid) from public;

-- ---------------------------------------------------------------------------------------------
-- Na een betaling: code uitgeven of weer vrijgeven
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.korting_bij_betaling()
returns trigger language plpgsql security definer set search_path = '' as $$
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
end $$;
revoke execute on function privaat.korting_bij_betaling() from public;
create trigger korting_bij_betaling after update of status on public.betalingen
  for each row execute function privaat.korting_bij_betaling();

-- ---------------------------------------------------------------------------------------------
-- Boeken en kopen met korting
-- ---------------------------------------------------------------------------------------------
drop function public.boek_losse_les(uuid, text, text);
create function public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text, p_code text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function public.koop_strippenkaart(p_kaartsoort uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ---------------------------------------------------------------------------------------------
-- Betaalscherm en bevestiging: korting en een nieuwe code erbij
-- ---------------------------------------------------------------------------------------------
create or replace function public.betaling_bekijken(p_betaling uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
end $$;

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
      'aantal_lessen', v_info -> 'aantal_lessen', 'bedrag_cent', p.bedrag_cent,
      'kortingscode', v_info -> 'kortingscode');
  end if;
  return jsonb_build_object('betaling_id', p.id, 'status', v_status, 'nieuw_betaald', false);
end $$;

-- ---------------------------------------------------------------------------------------------
-- Aanbod: actiekaarten alleen als de actie loopt, en welke acties er lopen
-- ---------------------------------------------------------------------------------------------
create or replace function public.boek_aanbod()
returns jsonb language sql stable security definer set search_path = '' as $$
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
$$;

-- ---------------------------------------------------------------------------------------------
-- Rechten
-- ---------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['boek_losse_les(uuid, text, text, text)', 'koop_strippenkaart(uuid, text, text)',
                           'betaling_verwerk_mollie(text, text, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Account gekoppeld aan de klant uit het boekenmodel, en een factuur bij elke geslaagde betaling (6 december 2026).
-- Uitgangspunten:
--  * De koppeling is uitdrukkelijk en vraagt twee bewijzen: het account heeft een bevestigd e-mailadres dat gelijk is
--    aan dat van de klant, en de ingelogde gebruiker toont de toegangscode uit de persoonlijke link in de mail.
--    Alleen een bevestigd adres is te weinig: iemand kan vooraf een account aanmaken op andermans adres met een eigen
--    wachtwoord, en als de echte eigenaar de bevestigingsmail aanklikt, zou dat account anders meteen alles zien
--    (bevinding tegenlezing 6-12). De link in de mail blijft werken, ook zonder account.
--  * De koppeling staat in een eigen tabel. Wijzigt het adres van het account, dan vervalt de toegang vanzelf,
--    want het adres wordt bij elk gebruik opnieuw vergeleken. Het overzicht maakt zelf nooit een klant aan.
--  * Een fout bij het maken van de factuur draait de betaling nooit terug: de fout komt in privaat.factuurfouten
--    en de betaling slaagt. De factuur is daarna alsnog te maken met privaat.factuur_alsnog().
--  * Elke betaling die op "betaald" komt, krijgt precies één factuur met een doorlopend nummer per jaar.
--    De teller loopt mee in dezelfde transactie als de betaling, dus er vallen geen gaten.
--  * De gegevens van de verkoper en de btw-regeling worden op het moment van factureren vastgelegd in de factuur.
--    Zolang ze in bedrijfsgegevens niet zijn ingevuld, toont de site het stuk als betaalbewijs.
--  * Een betaling die na de termijn binnenkomt (betaald_na_verlopen) krijgt geen factuur: dat geld gaat terug.
--    Een terugboeking laat de factuur staan; de status van de betaling staat erbij. Een creditfactuur is nog niet gebouwd.

-- ---------------------------------------------------------------------------------------------
-- Gegevens van de verkoper (één regel, in te vullen door de beheerder)
-- ---------------------------------------------------------------------------------------------
create table public.bedrijfsgegevens (
  id boolean primary key default true check (id),
  handelsnaam text not null default 'Naald&Raad' check (char_length(btrim(handelsnaam)) between 1 and 80),
  straat_huisnummer text check (straat_huisnummer is null or char_length(btrim(straat_huisnummer)) between 1 and 120),
  postcode text check (postcode is null or postcode ~ '^[0-9]{4} ?[A-Za-z]{2}$'),
  plaats text check (plaats is null or char_length(btrim(plaats)) between 1 and 80),
  kvk text check (kvk is null or kvk ~ '^[0-9]{8}$'),
  btw_id text check (btw_id is null or btw_id ~ '^NL[0-9]{9}B[0-9]{2}$'),
  btw_regeling text not null default 'onbekend' check (btw_regeling in ('onbekend', 'kor', 'btw')),
  btw_percentage numeric(4, 1) not null default 21.0 check (btw_percentage between 0 and 30)
);
insert into public.bedrijfsgegevens (id) values (true);
comment on table public.bedrijfsgegevens is
  'Gegevens van de verkoper voor op de factuur. btw_regeling: kor = kleineondernemersregeling (geen btw op de factuur), btw = prijzen zijn inclusief btw_percentage. Onbekend tot Judith het bevestigt.';

alter table public.bedrijfsgegevens enable row level security;
revoke all on table public.bedrijfsgegevens from anon, authenticated;
grant select, update on table public.bedrijfsgegevens to authenticated;
create policy "Beheerders lezen bedrijfsgegevens" on public.bedrijfsgegevens for select to authenticated
  using ((select privaat.is_beheerder()));
create policy "Beheerders wijzigen bedrijfsgegevens" on public.bedrijfsgegevens for update to authenticated
  using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()));

-- ---------------------------------------------------------------------------------------------
-- Facturen
-- ---------------------------------------------------------------------------------------------
create table privaat.factuurteller (
  jaar integer primary key check (jaar between 2026 and 2100),
  laatste integer not null check (laatste >= 1)
);
alter table privaat.factuurteller enable row level security;
revoke all on table privaat.factuurteller from public, anon, authenticated;

create table public.facturen (
  id uuid primary key default gen_random_uuid(),
  nummer text not null unique check (nummer ~ '^[0-9]{4}-[0-9]{4,}$'),
  jaar integer not null,
  volgnummer integer not null check (volgnummer >= 1),
  betaling_id uuid not null unique references public.betalingen (id),
  klant_id uuid not null references public.klanten (id),
  datum date not null,
  naam text not null,
  omschrijving text not null,
  bedrag_cent integer not null check (bedrag_cent > 0),
  btw_regeling text not null check (btw_regeling in ('onbekend', 'kor', 'btw')),
  btw_percentage numeric(4, 1),
  btw_cent integer check (btw_cent is null or btw_cent between 0 and bedrag_cent),
  verkoper jsonb not null,
  aangemaakt_op timestamptz not null default now(),
  constraint factuur_volgnummer_uniek unique (jaar, volgnummer)
);
create index facturen_klant on public.facturen (klant_id);
comment on table public.facturen is
  'Eén factuur per geslaagde betaling. Wordt niet gewijzigd of verwijderd (fiscale bewaarplicht zeven jaar).';

alter table public.facturen enable row level security;
revoke all on table public.facturen from anon, authenticated;
grant select on table public.facturen to authenticated;
create policy "Beheerders lezen facturen" on public.facturen for select to authenticated
  using ((select privaat.is_beheerder()));

-- Onveranderlijk: ook de service-rol en latere functies wijzigen of verwijderen geen factuur.
revoke insert, update, delete, truncate on table public.facturen from service_role;
create or replace function privaat.factuur_vast()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Een factuur wordt niet gewijzigd of verwijderd.' using errcode = '42501';
end $$;
revoke execute on function privaat.factuur_vast() from public;
create trigger factuur_vast before update or delete on public.facturen
  for each row execute function privaat.factuur_vast();

-- Fouten bij het factureren: alleen de betaling en de foutcode, geen persoonsgegevens.
create table privaat.factuurfouten (
  id bigint generated always as identity primary key,
  betaling_id uuid not null,
  foutcode text not null,
  op timestamptz not null default now()
);
alter table privaat.factuurfouten enable row level security;
revoke all on table privaat.factuurfouten from public, anon, authenticated;

-- Maakt de factuur bij een betaalde betaling: nummer uitgeven en alles vastleggen. Doet niets als hij er al is.
create or replace function privaat.maak_factuur(p_betaling uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p public.betalingen; v_jaar integer; v_nr integer; v_info jsonb; v_oms text; v_naam text; g public.bedrijfsgegevens;
  v_les timestamptz; v_btw integer;
begin
  select * into p from public.betalingen where id = p_betaling;
  if not found or p.status <> 'betaald' or p.bedrag_cent <= 0 then return; end if;
  if exists (select 1 from public.facturen f where f.betaling_id = p.id) then return; end if;

  v_jaar := extract(year from now() at time zone 'Europe/Amsterdam')::integer;
  insert into privaat.factuurteller as t (jaar, laatste) values (v_jaar, 1)
    on conflict (jaar) do update set laatste = t.laatste + 1
    returning t.laatste into v_nr;

  v_info := public.betaling_bekijken(p.id);
  v_oms := coalesce(v_info ->> 'omschrijving', 'Les bij Naald&Raad');
  v_les := (v_info ->> 'les_begint_op')::timestamptz;
  if p.soort = 'losse_les' and v_les is not null then
    v_oms := v_oms || ', les op ' || to_char(v_les at time zone 'Europe/Amsterdam', 'DD-MM-YYYY');
  elsif p.soort = 'cursus' then
    v_oms := 'Cursus ' || v_oms || ' (' || coalesce(v_info ->> 'aantal_lessen', '?') || ' lessen vanaf '
      || coalesce(to_char(v_les at time zone 'Europe/Amsterdam', 'DD-MM-YYYY'), '?') || ')';
  end if;

  select k.voornaam into v_naam from public.klanten k where k.id = p.klant_id;
  select * into strict g from public.bedrijfsgegevens;
  v_btw := case g.btw_regeling
    when 'btw' then round(p.bedrag_cent * g.btw_percentage / (100 + g.btw_percentage))::integer
    when 'kor' then 0 end;

  insert into public.facturen (nummer, jaar, volgnummer, betaling_id, klant_id, datum, naam, omschrijving, bedrag_cent,
                               btw_regeling, btw_percentage, btw_cent, verkoper)
  values (v_jaar::text || '-' || lpad(v_nr::text, greatest(4, char_length(v_nr::text)), '0'), v_jaar, v_nr, p.id, p.klant_id,
          (now() at time zone 'Europe/Amsterdam')::date, v_naam, v_oms, p.bedrag_cent,
          g.btw_regeling, case when g.btw_regeling = 'btw' then g.btw_percentage end, v_btw,
          jsonb_build_object('handelsnaam', g.handelsnaam, 'straat_huisnummer', g.straat_huisnummer,
                             'postcode', g.postcode, 'plaats', g.plaats, 'kvk', g.kvk, 'btw_id', g.btw_id));
end $$;
revoke execute on function privaat.maak_factuur(uuid) from public;

-- Na de overgang naar betaald. Het blok met exception is een eigen deeltransactie: gaat het factureren mis, dan
-- rolt alleen dat deel terug (ook de teller, dus geen gat) en blijft de betaling staan.
create or replace function privaat.factuur_bij_betaling()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if new.status <> 'betaald' or old.status = 'betaald' then return new; end if;
  begin
    perform privaat.maak_factuur(new.id);
  exception when others then
    get stacked diagnostics v_code = returned_sqlstate;
    insert into privaat.factuurfouten (betaling_id, foutcode) values (new.id, v_code);
  end;
  return new;
end $$;
revoke execute on function privaat.factuur_bij_betaling() from public;
create trigger factuur_bij_betaling after update of status on public.betalingen
  for each row execute function privaat.factuur_bij_betaling();

-- Herstel na een fout: alsnog factureren en de foutregel weghalen. Alleen voor de eigenaar van de database.
create or replace function privaat.factuur_alsnog(p_betaling uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.maak_factuur(p_betaling);
  if exists (select 1 from public.facturen f where f.betaling_id = p_betaling) then
    delete from privaat.factuurfouten where betaling_id = p_betaling;
  end if;
end $$;
revoke execute on function privaat.factuur_alsnog(uuid) from public;

-- ---------------------------------------------------------------------------------------------
-- De klant die bij het ingelogde account hoort (zonder er een aan te maken)
-- ---------------------------------------------------------------------------------------------
create table privaat.account_koppelingen (
  account_id uuid primary key references auth.users (id) on delete cascade,
  klant_id uuid not null unique references public.klanten (id),
  gekoppeld_op timestamptz not null default now()
);
alter table privaat.account_koppelingen enable row level security;
revoke all on table privaat.account_koppelingen from public, anon, authenticated;

-- Het bevestigde adres van het ingelogde account, of een fout.
create or replace function privaat.account_email()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_email text; v_bevestigd timestamptz;
begin
  if auth.uid() is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  select lower(u.email), u.email_confirmed_at into v_email, v_bevestigd from auth.users u where u.id = auth.uid();
  if v_email is null then perform privaat.boek_fout('niet_ingelogd', 'Log eerst in met je account.'); end if;
  if v_bevestigd is null then
    perform privaat.boek_fout('account_niet_bevestigd', 'Bevestig eerst je e-mailadres met de link in de mail die we je stuurden.');
  end if;
  return v_email;
end $$;
revoke execute on function privaat.account_email() from public;

create or replace function privaat.klant_bij_account()
returns public.klanten language plpgsql stable security definer set search_path = '' as $$
declare v_email text := privaat.account_email(); k public.klanten;
begin
  -- Gekoppeld, en het adres klopt nog steeds.
  select kl.* into k from privaat.account_koppelingen ak join public.klanten kl on kl.id = ak.klant_id
    where ak.account_id = auth.uid() and kl.email = v_email;
  return k;  -- leeg (id is null) als er niets gekoppeld is
end $$;
revoke execute on function privaat.klant_bij_account() from public;

-- Koppelen: de ingelogde gebruiker toont de code uit de persoonlijke link, en het adres van het account is dat van
-- de klant. De foutmelding verraadt niet of de code bij een ander adres bestaat.
create or replace function public.koppel_account(p_code uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_email text := privaat.account_email(); k public.klanten;
begin
  select * into k from public.klanten where toegangscode = p_code and email = v_email;
  if not found then
    perform privaat.boek_fout('niet_te_koppelen', 'Deze link hoort niet bij het e-mailadres van je account.');
  end if;
  insert into privaat.account_koppelingen (account_id, klant_id) values (auth.uid(), k.id)
    on conflict (account_id) do update set klant_id = excluded.klant_id, gekoppeld_op = now();
  return jsonb_build_object('gekoppeld', true);
end $$;

-- Lessen en strippenkaarten in het account. Geeft ook de toegangscode mee, zodat afzeggen, verzetten en boeken met
-- een strip via de bestaande functies lopen.
create or replace function public.mijn_account_overzicht()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k public.klanten;
begin
  k := privaat.klant_bij_account();
  if k.id is null then
    -- 'te_koppelen' vertelt alleen de eigenaar van dit bevestigde adres dat er lessen op zijn adres staan.
    return jsonb_build_object('klant', false,
      'te_koppelen', exists (select 1 from public.klanten kl where kl.email = privaat.account_email()));
  end if;
  return public.mijn_overzicht(k.toegangscode) || jsonb_build_object('klant', true, 'toegangscode', k.toegangscode);
end $$;

-- Facturen van het account, nieuwste eerst.
create or replace function public.mijn_facturen()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k public.klanten;
begin
  k := privaat.klant_bij_account();
  if k.id is null then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'nummer', f.nummer, 'datum', f.datum, 'naam', f.naam, 'omschrijving', f.omschrijving,
      'bedrag_cent', f.bedrag_cent, 'btw_regeling', f.btw_regeling, 'btw_percentage', f.btw_percentage,
      'btw_cent', f.btw_cent, 'verkoper', f.verkoper, 'betaling_status', p.status)
      order by f.jaar desc, f.volgnummer desc)
    from public.facturen f join public.betalingen p on p.id = f.betaling_id
    where f.klant_id = k.id), '[]'::jsonb);
end $$;

revoke all on function public.mijn_account_overzicht(), public.mijn_facturen(), public.koppel_account(uuid) from public, anon;
grant execute on function public.mijn_account_overzicht(), public.mijn_facturen(), public.koppel_account(uuid) to authenticated;

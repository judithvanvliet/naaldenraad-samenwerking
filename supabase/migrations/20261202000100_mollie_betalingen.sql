-- Mollie-betalingen en veiligheid van het boeken (bouwplan 2-12-2026, stap 1; leidraad docs/2026-12-02-architectuurbesluit.md).
--  * Boeken en kopen kan alleen nog via de Edge Function `betaling-starten` (service-rol), die eerst Turnstile, validatie
--    en de grens op openstaande betalingen controleert. Bezoekers roepen die functies niet meer rechtstreeks aan.
--  * De webhook van Mollie verwerkt de uitkomst via het Mollie-id, ook alleen met de service-rol.
--  * Mollie laat een iDEAL- of kaartbetaling na 15 minuten verlopen en die termijn is niet in te stellen. Onze termijn
--    begint al bij het boeken, voordat Mollie de betaling aanmaakt, dus we houden de plek 20 minuten vast.
--  * Komt er toch geld binnen nadat de plek is vrijgegeven, dan krijgt de betaling de status `betaald_na_verlopen`.
--    Zo blijft zichtbaar dat Judith moet terugstorten. Een chargeback wordt `teruggeboekt`.
--  * Nagebootst betalen bestaat alleen nog lokaal (supabase/proef/proefgegevens.sql), nooit op productie.
--  * boek_met_strip, zeg_boeking_af en verzet_boeking blijven open voor bezoekers. Ze werken alleen met een geldige
--    toegangscode (uuid, niet te raden) en er gaat geen geld in om, dus Turnstile en een limiet voegen daar niets toe.

-- ---------------------------------------------------------------------------------------------
-- Betalingen: Mollie-gegevens en twee statussen erbij
-- ---------------------------------------------------------------------------------------------
alter table public.betalingen
  add column mollie_id text unique check (mollie_id ~ '^tr_[A-Za-z0-9]{4,40}$'),
  add column checkout_url text check (char_length(checkout_url) <= 500 and checkout_url ~ '^https://\S+$');
comment on column public.betalingen.mollie_id is 'Id van de betaling bij Mollie (tr_...). Leeg zolang Mollie de betaling nog niet heeft aangemaakt.';
comment on column public.betalingen.checkout_url is 'Betaallink van Mollie, zodat een bezoeker na een onderbreking verder kan met betalen.';

alter table public.betalingen drop constraint betalingen_status_check;
alter table public.betalingen add constraint betalingen_status_check
  check (status in ('open', 'betaald', 'mislukt', 'afgebroken', 'verlopen', 'betaald_na_verlopen', 'teruggeboekt'));
comment on column public.betalingen.status is
  'betaald_na_verlopen = geld ontvangen nadat de plek was vrijgegeven, Judith stort terug. teruggeboekt = chargeback via de bank.';

-- ---------------------------------------------------------------------------------------------
-- Betaaltermijn langer dan de 15 minuten van Mollie
-- ---------------------------------------------------------------------------------------------
alter table public.boek_instellingen alter column betaaltermijn_minuten set default 20;
update public.boek_instellingen set betaaltermijn_minuten = 20 where betaaltermijn_minuten < 20;
comment on column public.boek_instellingen.betaaltermijn_minuten is
  'Hoe lang een plek vastgehouden wordt tijdens het betalen. Moet langer zijn dan de vervaltijd bij Mollie (15 minuten voor iDEAL en kaart).';

-- ---------------------------------------------------------------------------------------------
-- Uitkomst van een betaling verwerken
-- ---------------------------------------------------------------------------------------------
-- Twee keer dezelfde melding verandert niets. Een betaling die na de termijn binnenkomt, levert geen plek op maar
-- wordt `betaald_na_verlopen`. Een strippenkaart houdt geen plek vast en wordt ook bij late betaling gewoon actief.
create or replace function privaat.verwerk_betaling(p_betaling uuid, p_uitkomst text)
returns text language plpgsql security definer set search_path = '' as $$
declare p public.betalingen; ks public.kaartsoorten;
begin
  if p_uitkomst not in ('betaald', 'mislukt', 'afgebroken', 'verlopen') then
    perform privaat.boek_fout('uitkomst_ongeldig', 'Onbekende uitkomst.');
  end if;
  select * into p from public.betalingen where id = p_betaling for update;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;

  -- Wij hadden de betaling al als verlopen afgesloten, maar het geld komt toch binnen.
  if p.status = 'verlopen' and p_uitkomst = 'betaald' then
    update public.betalingen set status = 'betaald_na_verlopen', afgehandeld_op = now() where id = p.id;
    return 'betaald_na_verlopen';
  end if;
  if p.status <> 'open' then return p.status; end if;  -- al afgehandeld: niets doen

  if p.verloopt_op <= now() then
    if p_uitkomst <> 'betaald' then p_uitkomst := 'verlopen';
    elsif p.soort <> 'strippenkaart' then p_uitkomst := 'betaald_na_verlopen';
    end if;
  end if;

  if p.soort = 'losse_les' then
    update public.boekingen set status = case when p_uitkomst = 'betaald' then 'geboekt' else 'vervallen' end, gewijzigd_op = now()
      where id = p.boeking_id;
  elsif p.soort = 'cursus' then
    if p_uitkomst = 'betaald' then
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

-- ---------------------------------------------------------------------------------------------
-- Grens: hooguit drie openstaande betalingen per e-mailadres
-- ---------------------------------------------------------------------------------------------
-- De klantregel wordt vergrendeld, zodat twee gelijktijdige verzoeken niet allebei onder de grens blijven.
create or replace function privaat.grens_open_betalingen(p_klant uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.klanten where id = p_klant for update;
  if (select count(*) from public.betalingen
      where klant_id = p_klant and status = 'open' and verloopt_op > now()) >= 3 then
    perform privaat.boek_fout('te_veel_open', 'Je hebt al drie betalingen openstaan. Rond die eerst af of probeer het later opnieuw.');
  end if;
end $$;
revoke execute on function privaat.grens_open_betalingen(uuid) from public;

-- ---------------------------------------------------------------------------------------------
-- Boeken met een strip: geen dubbel gebruik van de laatste strip
-- ---------------------------------------------------------------------------------------------
-- Eerst alle actieve kaarten van de klant vergrendelen in een aparte opdracht. De keuze van de kaart daarna ziet dan
-- het saldo na een gelijktijdige boeking die net klaar is. Een controle achteraf houdt een negatief saldo tegen.
create or replace function privaat.boek_strip(p_klant uuid, p_lesmoment uuid, p_reden text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten; s public.lessoorten; v_kaart uuid; v_boeking uuid;
begin
  m := privaat.lesmoment_boekbaar(p_lesmoment, p_klant);
  select * into s from public.lessoorten where id = m.lessoort_id;
  if not s.strip_geldig then perform privaat.boek_fout('strip_niet_geldig', 'Voor deze les kun je geen strip gebruiken.'); end if;
  perform 1 from public.strippenkaarten where klant_id = p_klant and status = 'actief' order by id for update;
  select k.id into v_kaart
    from public.strippenkaarten k join public.kaartsoorten ks on ks.id = k.kaartsoort_id
    where k.klant_id = p_klant and k.status = 'actief' and ks.doelgroep = s.doelgroep
      and k.geldig_tot >= m.begint_op and privaat.saldo(k.id) > 0
    order by k.geldig_tot, k.gekocht_op
    limit 1;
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
  if privaat.saldo(v_kaart) < 0 then perform privaat.boek_fout('geen_strippen', 'Je hebt geen strippen meer.'); end if;
  return v_boeking;
end $$;
revoke execute on function privaat.boek_strip(uuid, uuid, text) from public;

-- ---------------------------------------------------------------------------------------------
-- Boeken en kopen met betaling: alleen nog voor de service-rol, met de grens van drie
-- ---------------------------------------------------------------------------------------------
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

create or replace function public.boek_cursus(p_cursus uuid, p_voornaam text, p_email text)
returns jsonb language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ---------------------------------------------------------------------------------------------
-- Betaalscherm: ook de betaallink zolang de betaling openstaat
-- ---------------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------------
-- Functies voor de Edge Functions (alleen service-rol)
-- ---------------------------------------------------------------------------------------------

-- Na het aanmaken bij Mollie: id en betaallink vastleggen. Eén keer per betaling.
create or replace function public.betaling_koppel_mollie(p_betaling uuid, p_mollie_id text, p_checkout_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.betalingen set mollie_id = p_mollie_id, checkout_url = p_checkout_url
    where id = p_betaling and status = 'open' and mollie_id is null;
  if not found then perform privaat.boek_fout('betaling_niet_te_koppelen', 'Deze betaling staat niet meer open of is al gekoppeld.'); end if;
end $$;

-- Mollie kon de betaling niet aanmaken: meteen afsluiten, zodat de plek vrijkomt.
create or replace function public.betaling_start_mislukt(p_betaling uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  return privaat.verwerk_betaling(p_betaling, 'mislukt');
end $$;

-- Verwerkt wat de webhook bij Mollie heeft opgehaald. Het bedrag moet kloppen met onze eigen regel.
-- Geeft de nieuwe status terug, en alleen bij de eerste overgang naar betaald ook wat de bevestigingsmail nodig heeft.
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

-- ---------------------------------------------------------------------------------------------
-- Nagebootst betalen weg uit de database (staat nu in supabase/proef/proefgegevens.sql)
-- ---------------------------------------------------------------------------------------------
drop function if exists public.proef_betaling_afronden(uuid, text);

-- ---------------------------------------------------------------------------------------------
-- Rechten. Supabase geeft nieuwe functies standaard aan anon, authenticated en service_role, dus expliciet intrekken.
-- ---------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'boek_losse_les(uuid, text, text)', 'koop_strippenkaart(uuid, text, text)', 'boek_cursus(uuid, text, text)',
    'betaling_koppel_mollie(uuid, text, text)', 'betaling_start_mislukt(uuid)', 'betaling_verwerk_mollie(text, text, integer)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

-- Punten uit het overleg met Judith van 15 december 2026 (actielijst in de kluis).
--  1. cursusteksten: de beschrijvingen op de pagina Cursussen, door Judith zelf aan te passen (punt 12).
--  2. beheer_cursussen en beheer_cursus_opslaan: naam, toelichting, prijs en plekken van een cursus (punt 12).
--  3. eigen_acties: een nieuwe actie met een naam, een korting en een laatste dag (punt 13).
--  4. beheer_les_mail_klaarzetten: mail aan de deelnemers van een les, bijvoorbeeld na het verplaatsen (punt 11).
--  5. beheer_mail_afzenders en beheer_klantkaart: wie een mail stuurde, met doorklik naar wat iemand heeft (punt 14).
--  6. Het biaisband uit de toelichting van de cursus, want dat betaalt Judith zelf (punt 16).
-- Rollback: supabase/rollback/20261215000100_overleg_judith_down.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Teksten op de pagina Cursussen
-- ---------------------------------------------------------------------------------------------
create table public.cursusteksten (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  titel text not null check (char_length(btrim(titel)) between 1 and 80),
  opzet text not null default '' check (char_length(opzet) <= 200),
  voor_wie text not null default '' check (char_length(voor_wie) <= 1000),
  inbegrepen text not null default '' check (char_length(inbegrepen) <= 600),
  tekst text not null default '' check (char_length(tekst) <= 6000),
  boeken_tekst text check (char_length(boeken_tekst) <= 300),
  boeken_knop text check (char_length(boeken_knop) <= 60),
  boeken_url text check (boeken_url ~ '^https://' and char_length(boeken_url) <= 300),
  zichtbaar boolean not null default true,
  volgorde integer not null default 0,
  bijgewerkt_op timestamptz not null default now()
);
comment on table public.cursusteksten is 'Beschrijving per cursus of les op /cursussen. Platte tekst; een lege regel begint een nieuwe alinea.';
insert into public.cursusteksten (id, titel, opzet, voor_wie, inbegrepen, tekst, boeken_tekst, boeken_knop, boeken_url, zichtbaar, volgorde) values
  ('basiscursus', 'Basiscursus', '6 lessen van 2 uur, via de Volksuniversiteit Noordwijk', 'Iedereen die basiskennis wil opdoen of wiens naaikunsten flink zijn weggezakt. We nemen de naaimachine stap voor stap door en beginnen met een eenvoudig project.', 'Gebruik van de naaimachine, werkboek, oefenstoffen en koffie of thee.', 
   'Lijkt het je leuk om te leren werken met de naaimachine? In zes lessen leer je de basis van het naaien. Eerst leer je de machine kennen: hoe je hem inrijgt en instelt, hoe je de stof stikt en welke steken er allemaal zijn.

Als dat een beetje gaat, maken we verspreid over de lessen twee dingen: een totebag en een etui. Ik leg stap voor stap uit wat de bedoeling is en je maakt het onder begeleiding zelf. Na de basiscursus heb je dus meteen twee zelfgemaakte items en de basiskennis om daarna verder te gaan.

Alle benodigdheden zijn er, van tools tot fournituren en stoffen. Heb je een stofje liggen dat je graag wilt gebruiken? Neem het dan vooral mee. Er staan zes naaimachines klaar, en wil je leren naaien op je eigen machine van thuis, dan mag je die natuurlijk meenemen.', 'Voor deze cursus schrijf je je in via de Volksuniversiteit Noordwijk.', 'Inschrijven bij de Volksuniversiteit', 'https://www.vu-noordwijk.nl/activiteiten/naald-raad', true, 1),
  ('kleding-herstellen-en-maken', 'Kleding herstellen en (ver)maken', '6 lessen van 2 uur', 'Iedereen die de basis van de naaimachine al kent en de stap wil zetten naar het herstellen en maken van kleding. We oefenen eerst handige en creatieve reparatietechnieken en maken daarna samen een eigen mouwloos vest.', 'Gebruik van de naaimachine, werkboek (mag mee naar huis), oefenstoffen en koffie of thee.', 
   'Kun je al een beetje naaien en wil je leren hoe je je favoriete kleding een tweede leven geeft en zelf iets nieuws maakt? In deze cursus krijg je tips voor het repareren en veranderen van kleding, en maak je een nieuw kledingstuk.

We beginnen met praktische technieken om kleding te herstellen en aan te passen. Je leert onder andere een kledingstuk inkorten of verlengen, een gat onzichtbaar dichtmaken en met de naaimachine een knoopsgat maken. Daarnaast gaan we creatief aan de slag met zichtbare reparaties: je maakt je eigen patches om gaten te dichten en werkt vlekken of gaatjes stijlvol weg met borduurwerk.

Als je die technieken beheerst, maak je een mouwloos vest dat je het hele jaar kunt dragen. Je leert werken met een patroon en past het zo nodig aan op jouw maat. Daarna zet je het vest in elkaar, werk je het netjes af met biaisband, zet je er zakken op en maak je als je wilt een sluiting.

Neem zelf een stof mee voor het vest; voor alle andere benodigdheden zorg ik. Er staan zes goede naaimachines klaar, maar werk je liever op je eigen machine, neem die dan gewoon mee naar de les.', null, null, null, true, 2),
  ('upcycle-cursus', 'Upcycle-cursus', '6 lessen van 2 uur, wordt nog ingepland', 'Iedereen met basiskennis van de naaimachine die oude kleding of oud textiel op een creatieve en duurzame manier wil veranderen of omtoveren tot iets nieuws.', 'Gebruik van de naaimachine, werkboek, basisfournituren en koffie of thee.', 
   'Wereldwijd is er een enorm overschot aan kleding en textiel. Veel mooie stoffen en kledingstukken belanden onnodig op de afvalberg of blijven achter in de kast liggen, en dat is zonde, want met een beetje creativiteit geef je ze makkelijk een tweede leven.

In deze cursus van zes weken werk je onder begeleiding aan je eigen upcycleproject. Je neemt zelf een of meer kledingstukken mee, oude stoffen zoals tafelkleden of gordijnen, of een combinatie daarvan. Samen kijken we wat er kan: hoe veranderen we het model zodat het weer helemaal bij je past, of hoe toveren we het om tot iets nieuws?

Of je nu een te grote blouse vermaakt tot een hippe top, oude spijkerbroeken verwerkt tot een stoere tas of rok, of verschillende stoffen samenvoegt tot één ontwerp, ik begeleid je stap voor stap van idee tot eindresultaat. We werken met een werkboek vol tips en inspiratie dat je na afloop mee naar huis neemt.

Neem dus je eigen kledingstukken of stoffen mee; voor de tools en basisfournituren zorg ik. Er staan zes goede naaimachines klaar, maar heb je thuis een eigen machine waarop je liever werkt, neem die dan gewoon mee.', null, null, null, false, 3),
  ('eigen-project', 'Werken aan je eigen project', 'Les van 2 uur, per keer te boeken', 'De (licht) gevorderde naaister die zelfstandig met een naaimachine overweg kan en graag onder begeleiding aan een eigen project werkt.', 'Gebruik van de naaimachine, tools en basisfournituren, advies en koffie of thee.', 
   'Heb je al naai-ervaring, maar kom je thuis soms niet uit een ingewikkeld patroon of een lastige techniek? Of vind je het gewoon gezellig om samen met anderen aan een eigen project te werken? In deze les van twee uur werk je aan je eigen idee.

Neem je eigen patroon, stof of die oude jeans die je wilt upcyclen mee. Ik help je met de moeilijke stapjes, zoals het doorgronden van de werkbeschrijving, het inzetten van een lastige rits of het aanpassen van de pasvorm, zodat je weer vooruitkomt en toewerkt naar een mooi eindresultaat.

Je boekt deze les per keer. Je zit dus niet vast aan een reeks van een aantal weken en schrijft je in op de momenten dat het jou uitkomt en je hulp kunt gebruiken.

Er staan zes goede naaimachines klaar, met alle basistools en basisfournituren zoals garen, spelden en patroonpapier. Werk je liever op je eigen machine? Neem die dan gerust mee.', null, null, null, true, 4),
  ('kids-studio', 'Kids Studio', 'Woensdagmiddag, les van 1,5 uur, voorlopig per keer te boeken', 'Kinderen vanaf 8 jaar die zin hebben in een creatieve middag en willen leren werken met de naaimachine. We maken elke week een leuk project, zoals een scrunchie of een tasje, of we gaan upcyclen.', 'Gebruik van de naaimachine, basisstoffen en fournituren, limonade en een snackje.', 
   'Lijkt het je superleuk om je eigen spulletjes te maken op een echte naaimachine? Kom dan naar de Kids Studio! Ervaring is helemaal niet nodig. We werken op moderne naaimachines die vrij veilig zijn voor kinderen, onder andere omdat we de snelheid kunnen aanpassen. Er zijn maximaal zes plekken per les, zodat er genoeg aandacht is voor iedereen.

Ik leg alles stap voor stap uit en bedenk elke week een leuk project, zoals een scrunchie, een tasje of een knuffel (soms verspreid over twee of drie lessen). Jij kiest zelf de mooiste kleuren en stofjes uit en neemt je creatie na afloop trots mee naar huis.

De lessen zijn voorlopig per keer te boeken, zodat je kunt meedoen wanneer het jou uitkomt. Alle benodigdheden zijn er, maar heb je thuis een leuk stofje liggen waar je iets van wilt maken, neem dat dan vooral mee.', null, null, null, true, 5);
alter table public.cursusteksten enable row level security;
revoke all on table public.cursusteksten from anon, authenticated;
grant select on table public.cursusteksten to anon, authenticated;
grant update (titel, opzet, voor_wie, inbegrepen, tekst, zichtbaar) on table public.cursusteksten to authenticated;
create policy "Iedereen leest zichtbare cursusteksten" on public.cursusteksten for select to anon, authenticated using (zichtbaar);
create policy "Beheerders lezen alle cursusteksten" on public.cursusteksten for select to authenticated
  using ((select privaat.is_beheerder()));
create policy "Beheerders wijzigen cursusteksten" on public.cursusteksten for update to authenticated
  using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()));
create trigger cursusteksten_bijgewerkt before update on public.cursusteksten
  for each row execute function privaat.zet_bijgewerkt_op();

-- ---------------------------------------------------------------------------------------------
-- 2. Gegevens van een cursus
-- ---------------------------------------------------------------------------------------------
create or replace function public.beheer_cursussen()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', c.id, 'naam', c.naam, 'prijs_cent', c.prijs_cent, 'toelichting', c.toelichting, 'zichtbaar', c.zichtbaar,
      'plekken', l.plekken, 'bezet', coalesce(l.bezet, 0), 'lessen', coalesce(l.lessen, '[]'::jsonb)) order by l.eerste nulls last, c.naam)
    from public.cursussen c
    left join lateral (
      select min(m.begint_op) as eerste, min(m.max_deelnemers) as plekken, max(privaat.bezet(m.id)) as bezet,
             jsonb_agg(m.begint_op order by m.begint_op) as lessen
      from public.lesmomenten m where m.cursus_id = c.id and m.status = 'gepland') l on true), '[]'::jsonb);
end $$;

-- Wie al geboekt heeft, houdt de prijs die is betaald. Het aantal plekken kan niet onder het aantal deelnemers.
create or replace function public.beheer_cursus_opslaan(p_cursus uuid, p_naam text, p_toelichting text, p_prijs_cent integer, p_plekken integer)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cursussen; v_naam text := btrim(coalesce(p_naam, '')); v_bezet integer;
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  select * into c from public.cursussen where id = p_cursus for update;
  if not found then perform privaat.boek_fout('cursus_onbekend', 'Deze cursus bestaat niet.'); end if;
  if char_length(v_naam) not between 1 and 60 then perform privaat.boek_fout('naam_ongeldig', 'Geef de cursus een naam van hooguit 60 tekens.'); end if;
  if char_length(coalesce(p_toelichting, '')) > 300 then perform privaat.boek_fout('toelichting_te_lang', 'De toelichting mag hooguit 300 tekens zijn.'); end if;
  if p_prijs_cent is null or p_prijs_cent not between 100 and 1000000 then perform privaat.boek_fout('prijs_ongeldig', 'Vul een prijs in van minstens 1 euro.'); end if;
  if p_plekken is null or p_plekken not between 1 and 50 then perform privaat.boek_fout('plekken_ongeldig', 'Kies 1 tot en met 50 plekken.'); end if;
  if exists (select 1 from public.cursussen x where x.naam = v_naam and x.id <> c.id) then
    perform privaat.boek_fout('naam_bestaat', 'Er is al een cursus met deze naam.');
  end if;
  perform 1 from public.lesmomenten where cursus_id = c.id order by id for update;
  select max(privaat.bezet(m.id)) into v_bezet from public.lesmomenten m where m.cursus_id = c.id and m.status = 'gepland' and m.begint_op > now();
  if p_plekken < coalesce(v_bezet, 0) then
    perform privaat.boek_fout('plekken_te_weinig', 'Er staan al ' || v_bezet || ' deelnemers in deze cursus. Kies minstens zoveel plekken.');
  end if;
  -- De lessen van de cursus heten in het rooster en in Mijn lessen naar hun lessoort. Hoort die alleen bij deze cursus,
  -- dan verandert de naam daar mee.
  if v_naam <> c.naam then
    update public.lessoorten s set naam = v_naam
      where s.naam = c.naam
        and exists (select 1 from public.lesmomenten m where m.lessoort_id = s.id and m.cursus_id = c.id)
        and not exists (select 1 from public.lesmomenten m where m.lessoort_id = s.id and m.cursus_id is distinct from c.id)
        and not exists (select 1 from public.lessoorten x where x.naam = v_naam);
  end if;
  update public.cursussen set naam = v_naam, toelichting = btrim(coalesce(p_toelichting, '')), prijs_cent = p_prijs_cent where id = c.id;
  update public.lesmomenten set max_deelnemers = p_plekken where cursus_id = c.id and status = 'gepland' and begint_op > now();
end $$;

update public.cursussen set toelichting = replace(toelichting, 'exclusief stof en biasband voor je kledingstuk', 'exclusief stof voor je kledingstuk')
  where toelichting like '%stof en biasband voor je kledingstuk%';

-- ---------------------------------------------------------------------------------------------
-- 3. Eigen acties: korting voor iedereen die koopt, tot en met een laatste dag
-- ---------------------------------------------------------------------------------------------
create table public.eigen_acties (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (naam = btrim(naam) and char_length(naam) between 1 and 60),
  geldt_voor text not null check (geldt_voor in ('losse_les', 'strippenkaart', 'cursus')),
  procent integer check (procent between 1 and 90),
  korting_cent integer check (korting_cent between 100 and 100000),
  tot date not null,
  aan boolean not null default true,
  aangemaakt_op timestamptz not null default now(),
  constraint procent_of_bedrag check ((procent is null) <> (korting_cent is null))
);
comment on table public.eigen_acties is 'Acties die Judith zelf toevoegt, naast de drie vaste openingsacties. tot is de laatste dag (Nederlandse tijd).';
alter table public.eigen_acties enable row level security;
revoke all on table public.eigen_acties from anon, authenticated;
grant select, delete on table public.eigen_acties to authenticated;
grant insert (naam, geldt_voor, procent, korting_cent, tot, aan), update (naam, tot, aan) on table public.eigen_acties to authenticated;
create policy "Beheerders lezen eigen acties" on public.eigen_acties for select to authenticated using ((select privaat.is_beheerder()));
create policy "Beheerders voegen eigen acties toe" on public.eigen_acties for insert to authenticated with check ((select privaat.is_beheerder()));
create policy "Beheerders wijzigen eigen acties" on public.eigen_acties for update to authenticated
  using ((select privaat.is_beheerder())) with check ((select privaat.is_beheerder()));
create policy "Beheerders verwijderen eigen acties" on public.eigen_acties for delete to authenticated using ((select privaat.is_beheerder()));

-- De verwijzing houdt een actie vast die al bij een betaling is gebruikt: die kan uit, maar niet meer weg.
alter table public.betalingen add column actie_id uuid references public.eigen_acties (id);
alter table public.betalingen drop constraint betalingen_korting_check;
alter table public.betalingen
  add constraint betalingen_korting_check check (korting in ('strip_procent', 'tweede_les', 'eigen_actie')),
  add constraint actie_bij_eigen_actie check ((korting is not distinct from 'eigen_actie') = (actie_id is not null));

-- De lopende eigen actie met de meeste korting op dit bedrag. Er blijft altijd iets te betalen over.
create or replace function privaat.eigen_actie(p_soort text, p_prijs_cent integer)
returns table (id uuid, naam text, korting_cent integer) language sql stable security definer set search_path = '' as $$
  select k.id, k.naam, k.korting
  from (select a.id, a.naam, a.aangemaakt_op, coalesce(a.korting_cent, round(p_prijs_cent * a.procent / 100.0)::integer) as korting
        from public.eigen_acties a
        where a.geldt_voor = p_soort and a.aan and a.tot >= (now() at time zone 'Europe/Amsterdam')::date) k
  where k.korting > 0 and k.korting < p_prijs_cent
  order by k.korting desc, k.aangemaakt_op limit 1;
$$;
revoke execute on function privaat.eigen_actie(text, integer) from public;

CREATE OR REPLACE FUNCTION public.boek_losse_les(p_lesmoment uuid, p_voornaam text, p_email text, p_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  k public.klanten; m public.lesmomenten; s public.lessoorten; c public.kortingscodes; h public.betalingen;
  v_boeking uuid; v_betaling uuid; v_min integer; v_code text;
  a record; v_actie uuid; v_korting integer;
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

  -- Een eigen actie op losse lessen. Een code en een actie tellen niet op: geeft de actie minstens zoveel, dan hoeft de
  -- code niet, en dan bewaren we hem voor de klant.
  select * into a from privaat.eigen_actie('losse_les', s.prijs_cent);
  if c.id is not null and a.id is not null then
    if a.korting_cent >= c.korting_cent then
      perform privaat.boek_fout('code_niet_nodig', 'Op deze les geldt al een actie met minstens zoveel korting. Laat de code leeg en bewaar hem voor een andere les.');
    end if;
  elsif a.id is not null then
    v_actie := a.id;
  end if;
  v_korting := coalesce(c.korting_cent, case when v_actie is not null then a.korting_cent end, 0);

  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, status)
    values (m.id, k.id, 'los', 'wacht_op_betaling') returning id into v_boeking;
  insert into public.betalingen (klant_id, soort, boeking_id, bedrag_cent, korting, korting_cent, kortingscode_id, actie_id, verloopt_op)
    values (k.id, 'losse_les', v_boeking, s.prijs_cent - v_korting,
            case when c.id is not null then 'tweede_les' when v_actie is not null then 'eigen_actie' end, v_korting, c.id, v_actie,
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
        v_korting integer := 0; e record; v_soort text; v_actie uuid;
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
      v_soort := 'strip_procent';
    end if;
    -- Een eigen actie op strippenkaarten telt niet op bij de openingskorting: de hoogste geldt.
    select * into e from privaat.eigen_actie('strippenkaart', ks.prijs_cent);
    if e.id is not null and e.korting_cent > v_korting then
      v_korting := e.korting_cent;
      v_soort := 'eigen_actie';
      v_actie := e.id;
    end if;
  end if;
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal)
    values (k.id, ks.id, ks.strippen) returning id into v_kaart;
  insert into public.betalingen (klant_id, soort, kaart_id, bedrag_cent, korting, korting_cent, actie_id, verloopt_op)
    values (k.id, 'strippenkaart', v_kaart, ks.prijs_cent - v_korting,
            case when v_korting > 0 then v_soort end, v_korting, v_actie, now() + make_interval(mins => v_min))
    returning id into v_betaling;
  return jsonb_build_object('betaling_id', v_betaling);
end $function$;

CREATE OR REPLACE FUNCTION public.boek_cursus(p_cursus uuid, p_voornaam text, p_email text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k public.klanten; c public.cursussen; v_deelname uuid; v_betaling uuid; v_min integer; a record;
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
  select * into a from privaat.eigen_actie('cursus', c.prijs_cent);
  select betaaltermijn_minuten into v_min from public.boek_instellingen;
  insert into public.cursusdeelnames (cursus_id, klant_id) values (c.id, k.id) returning id into v_deelname;
  insert into public.boekingen (lesmoment_id, klant_id, betaalwijze, deelname_id, status)
    select m.id, k.id, 'cursus', v_deelname, 'wacht_op_betaling'
    from public.lesmomenten m where m.cursus_id = c.id and m.status = 'gepland';
  insert into public.betalingen (klant_id, soort, deelname_id, bedrag_cent, korting, korting_cent, actie_id, verloopt_op)
    values (k.id, 'cursus', v_deelname, c.prijs_cent - coalesce(a.korting_cent, 0),
            case when a.id is not null then 'eigen_actie' end, coalesce(a.korting_cent, 0), a.id, now() + make_interval(mins => v_min)) returning id into v_betaling;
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
    v_oms := v_oms || ' (' || coalesce((select ea.naam || ', korting' from public.eigen_acties ea where ea.id = p.actie_id), 'openingskorting') || ' ' || replace(to_char(p.korting_cent / 100.0, 'FM999990.00'), '.', ',') || ' euro)';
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
    if new.soort = 'losse_les' and new.korting is distinct from 'tweede_les' and new.bedrag_cent > 0 then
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
      'tweede_les', (select jsonb_build_object('tot', a.tot, 'korting_cent', a.korting_cent) from privaat.actie('tweede_les') a where a.id is not null),
      'eigen', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'naam', e.naam, 'geldt_voor', e.geldt_voor,
                           'procent', e.procent, 'korting_cent', e.korting_cent, 'tot', e.tot) order by e.tot, e.naam)
                         from public.eigen_acties e where e.aan and e.tot >= (now() at time zone 'Europe/Amsterdam')::date), '[]'::jsonb)),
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

-- ---------------------------------------------------------------------------------------------
-- 4. Mail aan de deelnemers van een les
-- ---------------------------------------------------------------------------------------------
-- De ontvangers komen uit de boekingen, nooit uit de browser. Elk adres krijgt een eigen mail. De verzendrem is
-- dezelfde als bij antwoorden (8 per 5 minuten, 100 per dag); de mails van deze keer tellen mee.
create or replace function public.beheer_les_mail_klaarzetten(p_lesmoment uuid, p_tekst text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_les text; v_aan text[]; n integer; v_net integer;
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor het beheer.'); end if;
  if char_length(btrim(coalesce(p_tekst, ''))) = 0 or char_length(p_tekst) > 20000 then
    perform privaat.boek_fout('mail_tekst', 'Schrijf een bericht van hooguit 20.000 tekens.');
  end if;
  select s.naam into v_les from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id where m.id = p_lesmoment;
  if not found then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet.'); end if;
  select array_agg(distinct k.email) into v_aan from public.boekingen b join public.klanten k on k.id = b.klant_id
    where b.lesmoment_id = p_lesmoment and b.status = 'geboekt';
  n := coalesce(array_length(v_aan, 1), 0);
  if n = 0 then perform privaat.boek_fout('geen_deelnemers', 'Er staan geen deelnemers bij deze les.'); end if;
  -- Eén hele les mag altijd in één keer, ook met meer dan acht deelnemers; daarna geldt de rem.
  select count(*) into v_net from public.mail_berichten m where m.richting = 'uit' and m.map is null and m.aangemaakt_op > now() - interval '5 minutes';
  if v_net > 0 and n + v_net > 8 then
    perform privaat.boek_fout('mail_rem', 'Je hebt net veel mail verstuurd. Wacht een paar minuten.');
  end if;
  if n + (select count(*) from public.mail_berichten m where m.richting = 'uit' and m.map is null and m.aangemaakt_op > now() - interval '1 day') > 100 then
    perform privaat.boek_fout('mail_rem', 'Je hebt vandaag het maximum aantal mails verstuurd.');
  end if;
  return jsonb_build_object('aan', to_jsonb(v_aan), 'onderwerp', 'Je les is verplaatst: ' || v_les);
end $$;

-- ---------------------------------------------------------------------------------------------
-- 5. Wie stuurde deze mail
-- ---------------------------------------------------------------------------------------------
-- Per adres uit de gesprekken: een cursist of ouder (klant of account), of iemand die alleen het formulier op de site invulde.
create or replace function public.beheer_mail_afzenders()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor het beheer.'); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('email', g.email,
      'naam', coalesce(p.voornaam || ' ' || p.achternaam, k.voornaam, a.voornaam),
      'soort', case when p.id is not null or k.id is not null then 'cursist' else 'site' end))
    from (select distinct email from public.mail_gesprekken) g
    left join public.klanten k on k.email = g.email
    left join public.aanmeldingen a on a.email = g.email
    left join auth.users u on lower(u.email) = g.email
    left join public.profielen p on p.id = u.id), '[]'::jsonb);
end $$;

-- Wat iemand bij Naald&Raad heeft staan. Alleen wat het beheer toch al toont, nu bij elkaar op één adres.
create or replace function public.beheer_klantkaart(p_email text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); k public.klanten; p public.profielen; a public.aanmeldingen;
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor het beheer.'); end if;
  select * into k from public.klanten where email = v_email;
  select pr.* into p from auth.users u join public.profielen pr on pr.id = u.id where lower(u.email) = v_email;
  select * into a from public.aanmeldingen where email = v_email;
  return jsonb_build_object(
    'email', v_email,
    'naam', coalesce(p.voornaam || ' ' || p.achternaam, k.voornaam, a.voornaam),
    'telefoon', p.telefoon,
    'account', p.id is not null,
    'kinderen', coalesce((select jsonb_agg(c.voornaam order by c.voornaam) from public.kinderen c where c.ouder_id = p.id), '[]'::jsonb),
    'aangemeld_op', a.aangemeld_op,
    'interesses', coalesce(to_jsonb(a.interesses), '[]'::jsonb),
    'kaarten', coalesce((select jsonb_agg(jsonb_build_object('naam', ks.naam, 'saldo', privaat.saldo(c.id),
                           'strippen_totaal', c.strippen_totaal, 'geldig_tot', c.geldig_tot) order by c.geldig_tot)
                         from public.strippenkaarten c join public.kaartsoorten ks on ks.id = c.kaartsoort_id
                         where c.klant_id = k.id and c.status = 'actief' and c.geldig_tot > now()), '[]'::jsonb),
    'lessen', coalesce((select jsonb_agg(jsonb_build_object('les', s.naam, 'begint_op', m.begint_op, 'betaalwijze', b.betaalwijze,
                          'kind', c.voornaam) order by m.begint_op)
                        from public.boekingen b join public.lesmomenten m on m.id = b.lesmoment_id
                        join public.lessoorten s on s.id = m.lessoort_id left join public.kinderen c on c.id = b.kind_id
                        where b.klant_id = k.id and b.status = 'geboekt' and m.begint_op > now()), '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------------------------
-- Rechten: alleen voor ingelogde gebruikers, en elke functie controleert zelf of het een beheerder is
-- ---------------------------------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array['beheer_cursussen()', 'beheer_cursus_opslaan(uuid, text, text, integer, integer)',
                           'beheer_les_mail_klaarzetten(uuid, text)', 'beheer_mail_afzenders()', 'beheer_klantkaart(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

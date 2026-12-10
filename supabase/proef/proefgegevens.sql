-- Proefgegevens voor de demo van boeken en betalen. Nooit op productie draaien: zet proefmodus aan.
-- Rooster, groepsgrootte en prijzen komen uit de antwoorden van Judith van 27-11-2026.
-- Nog verzonnen: tijd en prijs van de proefworkshop voor kinderen op 23 december.
-- De cursus Kleding herstellen en (ver)maken (6 lessen, 185 euro) staat er nog niet in: die wordt als pakket geboekt.
-- Opnieuw draaien mag; bestaande rijen blijven staan.

update public.boek_instellingen set proefmodus = true;

-- Nagebootst betalen, alleen lokaal. Sinds migratie 20261202000100 staat deze functie niet meer in de database van
-- productie. Werkt bovendien alleen als proefmodus aan staat.
create or replace function public.proef_betaling_afronden(p_betaling uuid, p_uitkomst text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not privaat.proefmodus() then perform privaat.boek_fout('geen_proefmodus', 'Proefbetalen staat uit.'); end if;
  return jsonb_build_object('status', privaat.verwerk_betaling(p_betaling, p_uitkomst));
end $$;
revoke all on function public.proef_betaling_afronden(uuid, text) from public, authenticated;
grant execute on function public.proef_betaling_afronden(uuid, text) to anon;

-- Zolang de Edge Function betaling-starten lokaal nog niet draait, mag de demo rechtstreeks boeken. Alleen lokaal.
grant execute on function public.boek_losse_les(uuid, text, text, text) to anon;
grant execute on function public.koop_strippenkaart(uuid, text, text) to anon;
grant execute on function public.boek_cursus(uuid, text, text) to anon;

insert into public.lessoorten (naam, doelgroep, strip_geldig, prijs_cent, duur_minuten, max_deelnemers) values
  ('Werken aan je eigen project', 'volwassenen', true, 3500, 120, 8),
  ('Kids Studio', 'kinderen', true, 2750, 90, 6),
  ('Proefworkshop kinderen', 'kinderen', false, 0, 60, 6)
on conflict (naam) do update set doelgroep = excluded.doelgroep, strip_geldig = excluded.strip_geldig,
  prijs_cent = excluded.prijs_cent, duur_minuten = excluded.duur_minuten, max_deelnemers = excluded.max_deelnemers, zichtbaar = true;

-- Lessen uit de eerste, verzonnen versie van de demo: uit het zicht, en zonder boekingen ook uit de agenda.
update public.lessoorten set zichtbaar = false where naam in ('Upcycling', 'De basis');
-- Het oude rooster was dinsdagavond 19.30 uur (eigen project) en woensdag 14.30 uur (Kids Studio).
delete from public.lesmomenten m
  using public.lessoorten s
  where s.id = m.lessoort_id
    and (s.naam in ('Upcycling', 'De basis')
      or (s.naam = 'Werken aan je eigen project' and (m.begint_op at time zone 'Europe/Amsterdam')::time = time '19:30'
          and extract(isodow from m.begint_op at time zone 'Europe/Amsterdam') = 2)
      or (s.naam = 'Kids Studio' and (m.begint_op at time zone 'Europe/Amsterdam')::time = time '14:30'))
    and not exists (select 1 from public.boekingen b where b.lesmoment_id = m.id);

insert into public.kaartsoorten (naam, doelgroep, strippen, prijs_cent) values
  ('Strippenkaart 5 lessen', 'volwassenen', 5, 15500),
  ('Strippenkaart 8 lessen', 'volwassenen', 8, 23000),
  ('Strippenkaart 12 lessen', 'volwassenen', 12, 32000),
  ('Kids strippenkaart 5 lessen', 'kinderen', 5, 12500),
  ('Kids strippenkaart 8 lessen', 'kinderen', 8, 18900),
  ('Kids strippenkaart 12 lessen', 'kinderen', 12, 25900)
on conflict (naam) do update set doelgroep = excluded.doelgroep, strippen = excluded.strippen, prijs_cent = excluded.prijs_cent;

-- Twee gratis proefworkshops voor kinderen op woensdag 23 december 2026 (besluit John 3-12):
-- 10.00–11.00 en 11.15–12.15, elk zes plekken. Ouders melden hun kinderen aan met hun account.
-- Het oude moment van 14.00 uur gaat uit de agenda als er niemand op staat.
delete from public.lesmomenten m
using public.lessoorten s
where m.lessoort_id = s.id and s.naam = 'Proefworkshop kinderen'
  and m.begint_op = timestamp '2026-12-23 14:00' at time zone 'Europe/Amsterdam'
  and not exists (select 1 from public.boekingen b where b.lesmoment_id = m.id);
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
select s.id, t.begint at time zone 'Europe/Amsterdam', s.max_deelnemers
from public.lessoorten s
cross join (values (timestamp '2026-12-23 10:00'), (timestamp '2026-12-23 11:15')) as t(begint)
where s.naam = 'Proefworkshop kinderen'
on conflict (lessoort_id, begint_op) do nothing;

-- Vanaf de week van 11 januari 2027 tot en met maart, in Nederlandse tijd:
-- woensdagmiddag 14.00 uur Kids Studio en donderdagochtend 10.00 uur werken aan je eigen project, elke week.
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
select s.id, (d.dag::date + r.tijd) at time zone 'Europe/Amsterdam', s.max_deelnemers
from generate_series(date '2027-01-11', date '2027-03-31', interval '1 day') as d(dag)
join (values
  ('Kids Studio', 3, time '14:00'),
  ('Werken aan je eigen project', 4, time '10:00')
) as r(les, weekdag, tijd) on extract(isodow from d.dag::date) = r.weekdag
join public.lessoorten s on s.naam = r.les
on conflict (lessoort_id, begint_op) do nothing;

-- Cursus Kleding herstellen en (ver)maken: zes woensdagochtenden om de week vanaf 13 januari 2027, als pakket.
-- Judith noemde ook een keer vijf lessen; zes is aangehouden tot zij het bevestigt.
insert into public.lessoorten (naam, doelgroep, strip_geldig, prijs_cent, duur_minuten, max_deelnemers) values
  ('Kleding herstellen en (ver)maken', 'volwassenen', false, 3500, 120, 8)
on conflict (naam) do nothing;
insert into public.cursussen (naam, prijs_cent, toelichting) values
  ('Kleding herstellen en (ver)maken', 18500, 'Inclusief basismateriaal voor reparatie, exclusief stof en biasband voor je kledingstuk.')
on conflict (naam) do update set prijs_cent = excluded.prijs_cent, toelichting = excluded.toelichting;
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers, cursus_id)
select s.id, (d.dag + time '10:00') at time zone 'Europe/Amsterdam', s.max_deelnemers, c.id
from (values (date '2027-01-13'), (date '2027-01-27'), (date '2027-02-10'), (date '2027-02-24'), (date '2027-03-10'), (date '2027-03-24')) as d(dag)
join public.lessoorten s on s.naam = 'Kleding herstellen en (ver)maken'
join public.cursussen c on c.naam = 'Kleding herstellen en (ver)maken'
on conflict (lessoort_id, begint_op) do nothing;

-- Proefgegevens voor de demo van boeken en betalen. Alles hierin is verzonnen: lestijden, prijzen en groepsgrootte
-- zijn voorbeelden tot Judith ze heeft opgegeven. Nooit op productie draaien: zet proefmodus aan.
-- Opnieuw draaien mag; bestaande rijen blijven staan.

update public.boek_instellingen set proefmodus = true;

insert into public.lessoorten (naam, doelgroep, strip_geldig, prijs_cent, duur_minuten, max_deelnemers) values
  ('Werken aan je eigen project', 'volwassenen', true, 2750, 120, 8),
  ('Upcycling', 'volwassenen', true, 2750, 120, 8),
  ('De basis', 'volwassenen', false, 2750, 120, 8),
  ('Kids Studio', 'kinderen', false, 1750, 90, 6)
on conflict (naam) do nothing;

insert into public.kaartsoorten (naam, strippen, prijs_cent) values
  ('Strippenkaart 5 lessen', 5, 12500),
  ('Strippenkaart 8 lessen', 8, 19000),
  ('Strippenkaart 12 lessen', 12, 27000)
on conflict (naam) do nothing;

-- Acht weken vooruit, in Nederlandse tijd: dinsdagavond eigen project, woensdagmiddag Kids Studio,
-- donderdagavond de basis, en om de week op zaterdagochtend upcycling.
insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
select s.id, (d.dag::date + r.tijd) at time zone 'Europe/Amsterdam', s.max_deelnemers
from generate_series(current_date + 1, current_date + 56, interval '1 day') as d(dag)
join (values
  ('Werken aan je eigen project', 2, time '19:30', false),
  ('Kids Studio', 3, time '14:30', false),
  ('De basis', 4, time '19:30', false),
  ('Upcycling', 6, time '10:00', true)
) as r(les, weekdag, tijd, om_de_week) on extract(isodow from d.dag::date) = r.weekdag
join public.lessoorten s on s.naam = r.les
where not r.om_de_week or extract(week from d.dag::date)::int % 2 = 0
on conflict (lessoort_id, begint_op) do nothing;

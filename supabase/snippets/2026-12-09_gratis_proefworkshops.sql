-- Productiegegevens voor de twee gratis proefworkshops op woensdag 23 december 2026 (besluit John 3-12).
-- Alleen uitvoeren na akkoord van John, en pas nadat migratie 20261204000100_gratis_kinderlessen op productie staat.
-- Mag vaker draaien: bestaande rijen worden bijgewerkt of overgeslagen.
-- Raakt geen klant- of accountgegevens. Een moment met boekingen wordt nooit verwijderd.
begin;

-- De migratie moet er staan, anders zou een gratis les via de betaalroute (Mollie met € 0) gaan.
do $$
begin
  if to_regprocedure('public.boek_gratis_kinderen(uuid, uuid[])') is null then
    raise exception 'Migratie gratis_kinderlessen staat nog niet op dit project. Eerst die uitvoeren.';
  end if;
end $$;

insert into public.lessoorten (naam, doelgroep, strip_geldig, prijs_cent, duur_minuten, max_deelnemers)
values ('Proefworkshop kinderen', 'kinderen', false, 0, 60, 6)
on conflict (naam) do update set doelgroep = excluded.doelgroep, strip_geldig = excluded.strip_geldig,
  prijs_cent = excluded.prijs_cent, duur_minuten = excluded.duur_minuten, max_deelnemers = excluded.max_deelnemers, zichtbaar = true;

-- Een eerder moment op 23-12 om 14.00 uur gaat weg, maar alleen als er niemand op staat.
delete from public.lesmomenten m
using public.lessoorten s
where m.lessoort_id = s.id and s.naam = 'Proefworkshop kinderen'
  and m.begint_op = timestamp '2026-12-23 14:00' at time zone 'Europe/Amsterdam'
  and not exists (select 1 from public.boekingen b where b.lesmoment_id = m.id);

insert into public.lesmomenten (lessoort_id, begint_op, max_deelnemers)
select s.id, t.begint at time zone 'Europe/Amsterdam', 6
from public.lessoorten s
cross join (values (timestamp '2026-12-23 10:00'), (timestamp '2026-12-23 11:15')) as t(begint)
where s.naam = 'Proefworkshop kinderen'
on conflict (lessoort_id, begint_op) do nothing;

-- Teruglezen. Verwacht: twee rijen, 10:00 en 11:15, prijs 0, 60 minuten, 6 plekken, status gepland,
-- en max_kinderen_per_les 2.
select s.naam, s.prijs_cent, s.duur_minuten, m.begint_op at time zone 'Europe/Amsterdam' as begint, m.max_deelnemers, m.status
from public.lesmomenten m join public.lessoorten s on s.id = m.lessoort_id
where s.naam = 'Proefworkshop kinderen'
order by m.begint_op;
select max_kinderen_per_les from public.boek_instellingen;

commit;

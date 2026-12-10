-- De twee strippenkaarten van drie lessen voor de openingsactie (antwoord Judith op v-korting, 2-12).
-- Alleen uitvoeren na akkoord van John, en pas nadat migratie 20261210000100_kortingsacties op productie staat.
-- De kaarten zijn alleen te zien en te kopen als Judith de actie "Strippenkaart van drie lessen" in haar beheer
-- aanzet. Mag vaker draaien: een bestaande kaart met dezelfde naam wordt bijgewerkt.
-- Raakt geen klant- of accountgegevens.
begin;

do $$
begin
  if to_regclass('public.kortingsacties') is null then
    raise exception 'Migratie kortingsacties staat nog niet op dit project. Eerst die uitvoeren.';
  end if;
end $$;

insert into public.kaartsoorten (naam, doelgroep, strippen, prijs_cent, geldig_maanden, alleen_bij_actie) values
  ('Strippenkaart 3 lessen', 'volwassenen', 3, 9900, 12, true),
  ('Kids strippenkaart 3 lessen', 'kinderen', 3, 7900, 12, true)
on conflict (naam) do update
  set doelgroep = excluded.doelgroep, strippen = excluded.strippen, prijs_cent = excluded.prijs_cent,
      geldig_maanden = excluded.geldig_maanden, alleen_bij_actie = true;

-- Teruglezen: twee regels, beide alleen_bij_actie.
select naam, doelgroep, strippen, prijs_cent, alleen_bij_actie from public.kaartsoorten where alleen_bij_actie order by doelgroep desc;

commit;

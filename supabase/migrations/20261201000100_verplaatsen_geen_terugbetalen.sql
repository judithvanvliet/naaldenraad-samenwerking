-- Overleg 1 december 2026, punt 10: terugbetalen vervalt. Judith zegt een les niet af maar plant hem opnieuw in,
-- en dat mag alleen bij twee of minder aanmeldingen. De deelnemers verhuizen mee; een strip blijft gebruikt.
-- Een betaling die binnenkomt nadat de plek is vrijgegeven, telt als verlopen. Met een echte betaaldienst verloopt
-- de betaallink op hetzelfde moment als de vastgehouden plek, zodat er niet te laat betaald kan worden.

update public.betalingen set status = 'verlopen' where status = 'terug_te_betalen';
alter table public.betalingen drop constraint betalingen_status_check;
alter table public.betalingen add constraint betalingen_status_check
  check (status in ('open', 'betaald', 'mislukt', 'afgebroken', 'verlopen'));

create or replace function privaat.verwerk_betaling(p_betaling uuid, p_uitkomst text)
returns text language plpgsql security definer set search_path = '' as $$
declare p public.betalingen; ks public.kaartsoorten;
begin
  if p_uitkomst not in ('betaald', 'mislukt', 'afgebroken') then
    perform privaat.boek_fout('uitkomst_ongeldig', 'Onbekende uitkomst.');
  end if;
  select * into p from public.betalingen where id = p_betaling for update;
  if not found then perform privaat.boek_fout('betaling_onbekend', 'Deze betaling bestaat niet.'); end if;
  if p.status <> 'open' then return p.status; end if;  -- al afgehandeld: niets doen

  -- Na de termijn is de plek niet meer vastgehouden; de betaling telt dan niet meer.
  if p.verloopt_op <= now() then p_uitkomst := 'verlopen'; end if;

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

-- Afzeggen door de docent vervalt; daarvoor in de plaats komt verplaatsen.
drop function if exists public.beheer_les_afzeggen(uuid);

create or replace function public.beheer_les_verplaatsen(p_lesmoment uuid, p_nieuw_begint_op timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare m public.lesmomenten; n integer;
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor beheerders.'); end if;
  select * into m from public.lesmomenten where id = p_lesmoment for update;
  if not found or m.status <> 'gepland' then perform privaat.boek_fout('les_onbekend', 'Deze les bestaat niet of gaat niet door.'); end if;
  if p_nieuw_begint_op <= now() then perform privaat.boek_fout('les_voorbij', 'Kies een nieuw moment in de toekomst.'); end if;
  n := privaat.bezet(m.id);
  if n > 2 then
    perform privaat.boek_fout('te_veel_aanmeldingen', 'Een les met meer dan twee aanmeldingen gaat door en kan niet verplaatst worden.');
  end if;
  if exists (select 1 from public.lesmomenten where lessoort_id = m.lessoort_id and begint_op = p_nieuw_begint_op) then
    perform privaat.boek_fout('moment_bezet', 'Op dat moment staat deze les al in het rooster.');
  end if;
  update public.lesmomenten set begint_op = p_nieuw_begint_op where id = m.id;
  return n;
end $$;
revoke all on function public.beheer_les_verplaatsen(uuid, timestamptz) from public, anon;
grant execute on function public.beheer_les_verplaatsen(uuid, timestamptz) to authenticated;

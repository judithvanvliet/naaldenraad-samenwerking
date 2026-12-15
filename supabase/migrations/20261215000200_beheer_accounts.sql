-- Alle accounts en deelnemers in het beheer (verzoek John 15-12). Alleen lezen; er komen geen gegevens bij.
-- Geeft iedereen met een account (behalve beheerders) en iedereen die zonder account iets betaalde.
-- De details per persoon komen uit beheer_klantkaart. Rollback: supabase/rollback/20261215000200_beheer_accounts_down.sql
create or replace function public.beheer_accounts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then perform privaat.boek_fout('geen_beheerder', 'Alleen voor het beheer.'); end if;
  return coalesce((
    with mensen as (
      select lower(u.email) as email, p.voornaam || ' ' || p.achternaam as naam, p.telefoon, true as account,
             u.email_confirmed_at is not null as bevestigd, p.aangemaakt_op as sinds, p.id as account_id, k.id as klant_id
      from public.profielen p join auth.users u on u.id = p.id left join public.klanten k on k.email = lower(u.email)
      where not exists (select 1 from public.beheerders b where b.email = lower(u.email))
      union all
      select k.email, k.voornaam, null, false, true, k.aangemaakt_op, null, k.id
      from public.klanten k
      where exists (select 1 from public.betalingen b where b.klant_id = k.id and b.status = 'betaald')
        and not exists (select 1 from auth.users u join public.profielen p on p.id = u.id where lower(u.email) = k.email)
    )
    select jsonb_agg(jsonb_build_object(
      'email', m.email, 'naam', m.naam, 'telefoon', m.telefoon, 'account', m.account, 'bevestigd', m.bevestigd, 'sinds', m.sinds,
      'kinderen', coalesce((select jsonb_agg(c.voornaam order by c.voornaam) from public.kinderen c where c.ouder_id = m.account_id), '[]'::jsonb),
      'lessen', (select count(*) from public.boekingen b join public.lesmomenten l on l.id = b.lesmoment_id
                 where b.klant_id = m.klant_id and b.status = 'geboekt' and l.begint_op > now()))
      order by lower(m.naam), m.email)
    from mensen m), '[]'::jsonb);
end $$;
revoke all on function public.beheer_accounts() from public, anon;
grant execute on function public.beheer_accounts() to authenticated;

-- Laat /beheer een nette melding tonen aan ingelogde niet-beheerders,
-- zonder de allowlist zelf bloot te geven. Geeft alleen true/false voor de eigen sessie.
create or replace function public.ben_ik_beheerder()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select privaat.is_beheerder();
$$;
revoke all on function public.ben_ik_beheerder() from public, anon;
grant execute on function public.ben_ik_beheerder() to authenticated;

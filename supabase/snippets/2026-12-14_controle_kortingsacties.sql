-- Controle na migratie 20261210000100_kortingsacties en de snippet 2026-12-10_actiekaarten op productie.
-- Alleen lezen: verandert niets en mag altijd draaien. Elke regel hoort ok = true te geven.
-- Uitvoeren in de SQL Editor van Supabase, of met psql tegen het project.
select toets, ok from (values
  ('migratie geregistreerd',
     exists (select 1 from supabase_migrations.schema_migrations where version = '20261210000100')),
  ('drie acties, alle drie uit',
     (select count(*) = 3 and bool_and(not aan) from public.kortingsacties)),
  ('bedragen zoals afgesproken (15%, 15 euro, 90 dagen)',
     exists (select 1 from public.kortingsacties where id = 'strip_procent' and procent = 15)
     and exists (select 1 from public.kortingsacties where id = 'tweede_les' and korting_cent = 1500 and code_geldig_dagen = 90)),
  ('nog geen kortingscodes uitgegeven',
     not exists (select 1 from public.kortingscodes)),
  ('twee actiekaarten (na de snippet)',
     (select count(*) = 2 from public.kaartsoorten where alleen_bij_actie)),
  ('actiekaarten 99 en 79 euro',
     exists (select 1 from public.kaartsoorten where alleen_bij_actie and prijs_cent = 9900)
     and exists (select 1 from public.kaartsoorten where alleen_bij_actie and prijs_cent = 7900)),
  ('nieuwe boekfunctie, oude weg',
     to_regprocedure('public.boek_losse_les(uuid,text,text,text)') is not null
     and to_regprocedure('public.boek_losse_les(uuid,text,text)') is null),
  ('bezoekers kunnen niet zelf boeken (alleen via de Edge Function)',
     not has_function_privilege('anon', 'public.boek_losse_les(uuid,text,text,text)', 'execute')
     and not has_function_privilege('authenticated', 'public.koop_strippenkaart(uuid,text,text)', 'execute')),
  ('bezoekers lezen geen kortingscodes',
     not has_table_privilege('anon', 'public.kortingscodes', 'select')),
  ('trigger voor de code na betaling staat',
     exists (select 1 from pg_trigger where tgname = 'korting_bij_betaling' and not tgisinternal)),
  ('geen proeffuncties op productie',
     to_regprocedure('public.proef_betaling_afronden(uuid,text)') is null)
) as t(toets, ok);

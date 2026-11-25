#!/usr/bin/env bash
# Twee cursisten boeken tegelijk de laatste plek. Alleen lokaal draaien (lokale Supabase-stack).
# Verwacht: A geboekt, B krijgt "les_vol", en er staat precies één boeking. De testrijen worden opgeruimd.
set -u
P="docker exec -i supabase_db_naaldenraad psql -U postgres -tA"
L=00000000-0000-0000-0000-00000000cc01
$P -q <<SQL
insert into public.lesmomenten (id, lessoort_id, begint_op, max_deelnemers)
  select '$L', id, now() + interval '30 days 3 hours', 1 from public.lessoorten where strip_geldig limit 1;
insert into public.klanten (id, voornaam, email, toegangscode) values
  ('00000000-0000-0000-0000-00000000cca1','GelijkA','gelijk-a@example.test','00000000-0000-0000-0000-00000000ccb1'),
  ('00000000-0000-0000-0000-00000000cca2','GelijkB','gelijk-b@example.test','00000000-0000-0000-0000-00000000ccb2');
insert into public.strippenkaarten (klant_id, kaartsoort_id, strippen_totaal, status, gekocht_op, geldig_tot)
  select k, (select id from public.kaartsoorten limit 1), 5, 'actief', now(), now() + interval '12 months'
  from (values ('00000000-0000-0000-0000-00000000cca1'::uuid),('00000000-0000-0000-0000-00000000cca2'::uuid)) v(k);
SQL
( $P -c "begin; select 'A geboekt' from public.boek_met_strip('00000000-0000-0000-0000-00000000ccb1','$L'); select pg_sleep(3); commit;" 2>&1 | grep "A geboekt\|ERROR\|DETAIL" ) &
sleep 1
$P -c "select 'B geboekt' from public.boek_met_strip('00000000-0000-0000-0000-00000000ccb2','$L');" 2>&1 | grep "B geboekt\|ERROR\|DETAIL" | sed 's/^/B: /'
wait
N=$($P -c "select count(*) from public.boekingen where lesmoment_id='$L' and status='geboekt'")
$P -q -c "delete from public.kaartmutaties where kaart_id in (select id from public.strippenkaarten where klant_id in ('00000000-0000-0000-0000-00000000cca1','00000000-0000-0000-0000-00000000cca2')); delete from public.boekingen where lesmoment_id='$L'; delete from public.strippenkaarten where klant_id in ('00000000-0000-0000-0000-00000000cca1','00000000-0000-0000-0000-00000000cca2'); delete from public.klanten where id in ('00000000-0000-0000-0000-00000000cca1','00000000-0000-0000-0000-00000000cca2'); delete from public.lesmomenten where id='$L';"
if [ "$N" = "1" ]; then echo "OK precies één boeking op de laatste plek"; else echo "MISLUKT: $N boekingen op één plek"; exit 1; fi

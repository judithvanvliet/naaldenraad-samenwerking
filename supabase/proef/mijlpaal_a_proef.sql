-- Proefgegevens mijlpaal A. ALLEEN LOKAAL of in het testproject, nooit op productie.
-- Zet de Kids-proefworkshop klaar op woensdag 23 december 2026 om 14.00 uur (tijd nog niet bevestigd door Judith).
insert into public.lessoorten (naam, doelgroep, duur_minuten, max_deelnemers, lesblok_id, toelichting)
select 'Kids-proefworkshop', 'kinderen', 90, 6, id, 'Gratis proefworkshop in de kerstvakantie'
from public.lesblokken where titel = 'Kids Studio'
on conflict (naam) do nothing;

insert into public.lesmomenten (lessoort_id, begint_op, capaciteit, status)
select id, timestamptz '2026-12-23 14:00 Europe/Amsterdam', 6, 'open'
from public.lessoorten where naam = 'Kids-proefworkshop'
on conflict (lessoort_id, begint_op) do nothing;

-- Alleen voor de lokale stack (supabase start / db reset). Draait nooit op productie.
-- Productie: zet Judiths adres in beheerders via de SQL-editor (zie README, checklist).
insert into public.beheerders (email) values ('test-beheerder@example.test') on conflict do nothing;

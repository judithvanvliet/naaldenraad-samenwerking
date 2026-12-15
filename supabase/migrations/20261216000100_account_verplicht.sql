-- Boeken kan alleen nog met een account (besluit John 15-12). Geldt voor een losse les, een strippenkaart en een cursus;
-- de gratis kinderles vroeg al een account. In het beheer komt voortaan alleen mail van mensen met een account.
-- De Edge Function betaling-starten controleert de inlog en geeft het adres van dat account door. De controle hier is het
-- tweede slot: zonder bevestigd account op dit adres ontstaat er geen klant en geen betaling.
-- Rollback: supabase/rollback/20261216000100_account_verplicht_down.sql

create or replace function privaat.klant_voor(p_voornaam text, p_email text)
returns public.klanten language plpgsql security definer set search_path = '' as $$
declare k public.klanten; v_email text := lower(btrim(coalesce(p_email, ''))); v_naam text := btrim(coalesce(p_voornaam, ''));
begin
  if char_length(v_naam) not between 1 and 60 then perform privaat.boek_fout('naam_ongeldig', 'Vul je voornaam in.'); end if;
  if char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%' then
    perform privaat.boek_fout('email_ongeldig', 'Vul een geldig e-mailadres in.');
  end if;
  -- Een beheerder zonder profiel is geen klant.
  if not exists (select 1 from auth.users u join public.profielen p on p.id = u.id
                 where lower(u.email) = v_email and u.email_confirmed_at is not null) then
    perform privaat.boek_fout('account_nodig', 'Om te boeken heb je een account nodig. Log in of maak een account aan.');
  end if;
  insert into public.klanten (voornaam, email) values (v_naam, v_email)
    on conflict (email) do nothing;
  select * into k from public.klanten where email = v_email;
  return k;
end $$;
revoke execute on function privaat.klant_voor(text, text) from public;

/** Hoort dit adres bij iemand met een account? Alleen dan komt de mail in het beheer. */
create or replace function privaat.mail_bekend(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u join public.profielen p on p.id = u.id where lower(u.email) = lower(btrim(p_email)));
$$;
revoke execute on function privaat.mail_bekend(text) from public, anon, authenticated;

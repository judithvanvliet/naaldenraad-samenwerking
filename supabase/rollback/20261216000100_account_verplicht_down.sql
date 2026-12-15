-- Terugdraaien van 20261216000100_account_verplicht: boeken kan weer zonder account, en mail van klanten en aanmelders
-- komt weer in het beheer. Er gaan geen gegevens verloren.
create or replace function privaat.klant_voor(p_voornaam text, p_email text)
returns public.klanten language plpgsql security definer set search_path = '' as $$
declare k public.klanten; v_email text := lower(btrim(coalesce(p_email, ''))); v_naam text := btrim(coalesce(p_voornaam, ''));
begin
  if char_length(v_naam) not between 1 and 60 then perform privaat.boek_fout('naam_ongeldig', 'Vul je voornaam in.'); end if;
  if char_length(v_email) not between 5 and 254 or v_email not like '%_@_%._%' then
    perform privaat.boek_fout('email_ongeldig', 'Vul een geldig e-mailadres in.');
  end if;
  insert into public.klanten (voornaam, email) values (v_naam, v_email)
    on conflict (email) do nothing;
  select * into k from public.klanten where email = v_email;
  return k;
end $$;

create or replace function privaat.mail_bekend(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.klanten k where k.email = lower(btrim(p_email)))
      or exists (select 1 from public.aanmeldingen a where a.email = lower(btrim(p_email)))
      or exists (select 1 from auth.users u join public.profielen p on p.id = u.id where lower(u.email) = lower(btrim(p_email)));
$$;

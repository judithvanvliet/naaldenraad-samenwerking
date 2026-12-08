-- Postvak in het beheer (plan van 6 december, variant A; akkoord John 7 december).
-- De mailbox bij Mijndomein blijft de bron. De Edge Function mail-ophalen leest hem via IMAP en zet hier alleen
-- de mail neer van en aan adressen die al bij een klant, ouderaccount of aanmelding horen. Judith antwoordt in
-- platte tekst via mail-versturen. Geen bijlagen, geen HTML, geen volledige kopregels.
-- Lezen alleen voor beheerders. Schrijven alleen via de functies hieronder.
-- Rollback: supabase/rollback/20261208000100_mail_postvak_down.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Tabellen
-- ---------------------------------------------------------------------------------------------
create table public.mail_gesprekken (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  onderwerp text not null default '' check (char_length(onderwerp) <= 300),
  laatste_op timestamptz not null default now(),
  ongelezen integer not null default 0 check (ongelezen >= 0),
  afgehandeld boolean not null default false,
  aangemaakt_op timestamptz not null default now()
);
create index mail_gesprekken_email on public.mail_gesprekken (email);
create index mail_gesprekken_laatste on public.mail_gesprekken (laatste_op desc);
comment on table public.mail_gesprekken is 'Gesprekken met klanten uit de mailbox. Gekoppeld via het e-mailadres, net als klanten en accounts.';

create table public.mail_berichten (
  id uuid primary key default gen_random_uuid(),
  gesprek_id uuid not null references public.mail_gesprekken (id) on delete cascade,
  richting text not null check (richting in ('in', 'uit')),
  van text not null check (char_length(van) <= 254),
  aan text not null check (char_length(aan) <= 254),
  onderwerp text not null default '' check (char_length(onderwerp) <= 300),
  datum timestamptz not null,
  tekst text not null default '' check (char_length(tekst) <= 50000),
  heeft_bijlage boolean not null default false,
  message_id text not null unique check (char_length(message_id) between 3 and 500),
  in_reply_to text check (in_reply_to is null or char_length(in_reply_to) <= 500),
  map text check (map is null or char_length(map) <= 100),
  aangemaakt_op timestamptz not null default now()
);
create index mail_berichten_gesprek on public.mail_berichten (gesprek_id, datum);
-- Verstuurd vanuit het beheer (map leeg): daarop telt de verzendrem, niet op wat uit de verzonden map komt.
create index mail_berichten_uit on public.mail_berichten (aangemaakt_op) where richting = 'uit' and map is null;
comment on table public.mail_berichten is 'Alleen de platte tekst. Bij een bijlage staat alleen dat er een is; de bijlage blijft in de mailbox.';

-- Tot waar elke map is verwerkt. uidvalidity verandert als de server de map opnieuw nummert: dan begint het
-- ophalen opnieuw en voorkomt de unieke message_id dat iets dubbel binnenkomt.
create table privaat.mail_stand (
  map text primary key,
  uidvalidity bigint not null,
  laatste_uid bigint not null default 0,
  bijgewerkt_op timestamptz not null default now()
);
-- Alleen tijd, soort, aantallen en een foutcode. Geen adressen, onderwerpen of tekst.
create table privaat.mail_log (
  id bigint generated always as identity primary key,
  op timestamptz not null default now(),
  soort text not null check (soort in ('ophalen', 'versturen', 'opruimen')),
  aantal integer not null default 0,
  overgeslagen integer not null default 0,
  code text check (code is null or char_length(code) <= 60)
);
alter table privaat.mail_stand enable row level security;
alter table privaat.mail_log enable row level security;
revoke all on table privaat.mail_stand, privaat.mail_log from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Toegang: lezen alleen voor beheerders
-- ---------------------------------------------------------------------------------------------
alter table public.mail_gesprekken enable row level security;
alter table public.mail_berichten enable row level security;
revoke all on table public.mail_gesprekken, public.mail_berichten from anon, authenticated;
grant select on table public.mail_gesprekken, public.mail_berichten to authenticated;
create policy "Beheerders lezen gesprekken" on public.mail_gesprekken for select to authenticated using (privaat.is_beheerder());
create policy "Beheerders lezen mail" on public.mail_berichten for select to authenticated using (privaat.is_beheerder());

-- ---------------------------------------------------------------------------------------------
-- 3. Hulpfuncties
-- ---------------------------------------------------------------------------------------------
/** Hoort dit adres bij een klant, een ouderaccount of een aanmelding? Alleen dan komt de mail in het beheer. */
create or replace function privaat.mail_bekend(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.klanten k where k.email = lower(btrim(p_email)))
      or exists (select 1 from public.aanmeldingen a where a.email = lower(btrim(p_email)))
      or exists (select 1 from auth.users u join public.profielen p on p.id = u.id where lower(u.email) = lower(btrim(p_email)));
$$;
revoke execute on function privaat.mail_bekend(text) from public, anon, authenticated;

/** Onderwerp zonder Re:, Antw:, Fw: en dergelijke, om een gesprek zonder kopregels te herkennen. */
create or replace function privaat.mail_kaal_onderwerp(p text)
returns text language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(coalesce(p, ''), '^(\s*(re|antw|aw|fw|fwd|doorst)\s*(\[\d+\])?\s*:\s*)+', '', 'i')));
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Voor de functie mail-ophalen (alleen service_role)
-- ---------------------------------------------------------------------------------------------
create or replace function public.mail_stand(p_map text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_build_object('uidvalidity', s.uidvalidity, 'laatste_uid', s.laatste_uid)
                   from privaat.mail_stand s where s.map = p_map), jsonb_build_object('uidvalidity', null, 'laatste_uid', 0));
$$;

/**
 * Zet een rij opgehaalde of verstuurde berichten neer en werkt de stand van de map bij.
 * Elk bericht: message_id, in_reply_to, references (array), richting, van, aan, onderwerp, datum, tekst, heeft_bijlage.
 * Van en aan zijn kale adressen. Berichten van of aan een onbekend adres worden overgeslagen en alleen geteld.
 */
create or replace function public.mail_verwerk(p_map text, p_uidvalidity bigint, p_laatste_uid bigint, p_berichten jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b jsonb; v_tegen text; v_gesprek uuid; v_richting text; v_mid text; v_datum timestamptz; v_ond text;
  n_op integer := 0; n_over integer := 0; n_dubbel integer := 0; v_refs text[];
begin
  if jsonb_typeof(coalesce(p_berichten, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_berichten, '[]'::jsonb)) > 200 then
    raise exception 'Te veel of ongeldige berichten.' using errcode = 'P0001', detail = 'mail_invoer';
  end if;

  for b in select * from jsonb_array_elements(coalesce(p_berichten, '[]'::jsonb)) loop
    v_richting := b->>'richting';
    v_mid := left(btrim(coalesce(b->>'message_id', '')), 500);
    if v_richting not in ('in', 'uit') or char_length(v_mid) < 3 then
      n_over := n_over + 1;
      continue;
    end if;
    v_tegen := lower(btrim(case v_richting when 'in' then b->>'van' else b->>'aan' end));
    if v_tegen is null or not privaat.mail_bekend(v_tegen) then
      n_over := n_over + 1;
      continue;
    end if;
    if exists (select 1 from public.mail_berichten m where m.message_id = v_mid) then
      n_dubbel := n_dubbel + 1;
      continue;
    end if;
    v_datum := coalesce((b->>'datum')::timestamptz, now());
    v_ond := left(coalesce(b->>'onderwerp', ''), 300);
    select coalesce(array_agg(left(x, 500)), '{}') into v_refs
      from jsonb_array_elements_text(coalesce(b->'references', '[]'::jsonb)) x;
    if b->>'in_reply_to' is not null then v_refs := v_refs || left(b->>'in_reply_to', 500); end if;

    -- Gesprek: eerst via de kopregels, dan via adres en onderwerp (laatste 90 dagen), anders een nieuw gesprek.
    select m.gesprek_id into v_gesprek from public.mail_berichten m
      join public.mail_gesprekken g on g.id = m.gesprek_id
      where m.message_id = any (v_refs) and g.email = v_tegen
      order by m.datum desc limit 1;
    if v_gesprek is null then
      select g.id into v_gesprek from public.mail_gesprekken g
        where g.email = v_tegen and privaat.mail_kaal_onderwerp(g.onderwerp) = privaat.mail_kaal_onderwerp(v_ond)
          and g.laatste_op > v_datum - interval '90 days'
        order by g.laatste_op desc limit 1;
    end if;
    if v_gesprek is null then
      insert into public.mail_gesprekken (email, onderwerp, laatste_op) values (v_tegen, v_ond, v_datum) returning id into v_gesprek;
    end if;

    insert into public.mail_berichten (gesprek_id, richting, van, aan, onderwerp, datum, tekst, heeft_bijlage, message_id, in_reply_to, map)
    values (v_gesprek, v_richting, left(lower(btrim(coalesce(b->>'van', ''))), 254), left(lower(btrim(coalesce(b->>'aan', ''))), 254),
            v_ond, v_datum, left(coalesce(b->>'tekst', ''), 50000), coalesce((b->>'heeft_bijlage')::boolean, false), v_mid,
            left(b->>'in_reply_to', 500), p_map);

    update public.mail_gesprekken g
      set laatste_op = greatest(g.laatste_op, v_datum),
          -- Wie vanuit het beheer antwoordt, heeft het gesprek gelezen.
          ongelezen = case when v_richting = 'in' then g.ongelezen + 1 when p_map is null then 0 else g.ongelezen end,
          afgehandeld = case when v_richting = 'in' then false else g.afgehandeld end
      where g.id = v_gesprek;
    n_op := n_op + 1;
  end loop;

  if p_map is not null and p_uidvalidity is not null then
    insert into privaat.mail_stand as s (map, uidvalidity, laatste_uid, bijgewerkt_op)
      values (p_map, p_uidvalidity, coalesce(p_laatste_uid, 0), now())
      on conflict (map) do update set uidvalidity = excluded.uidvalidity,
        laatste_uid = case when s.uidvalidity = excluded.uidvalidity then greatest(s.laatste_uid, excluded.laatste_uid) else excluded.laatste_uid end,
        bijgewerkt_op = now();
  end if;
  insert into privaat.mail_log (soort, aantal, overgeslagen) values (case when p_map is null then 'versturen' else 'ophalen' end, n_op, n_over);
  return jsonb_build_object('opgeslagen', n_op, 'overgeslagen', n_over, 'dubbel', n_dubbel);
end $$;

revoke execute on function public.mail_stand(text), public.mail_verwerk(text, bigint, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.mail_stand(text), public.mail_verwerk(text, bigint, bigint, jsonb) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 5. Voor het beheer
-- ---------------------------------------------------------------------------------------------
/** Gelezen en afgehandeld zetten. Los van de leesstatus in de mailbox zelf. */
create or replace function public.beheer_mail_markeer(p_gesprek uuid, p_gelezen boolean default null, p_afgehandeld boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not privaat.is_beheerder() then
    raise exception 'Alleen voor het beheer.' using errcode = 'P0001', detail = 'geen_beheerder';
  end if;
  update public.mail_gesprekken g
    set ongelezen = case when p_gelezen is true then 0 else g.ongelezen end,
        afgehandeld = coalesce(p_afgehandeld, g.afgehandeld)
    where g.id = p_gesprek;
end $$;
revoke execute on function public.beheer_mail_markeer(uuid, boolean, boolean) from public, anon;
grant execute on function public.beheer_mail_markeer(uuid, boolean, boolean) to authenticated;

/**
 * Een antwoord klaarzetten: controleert beheerder, tekst en de verzendrem, en geeft ontvanger en kopregels.
 * De ontvanger komt altijd uit het gesprek, nooit uit de browser. Mijndomein staat 10 mails per 5 minuten toe;
 * wij houden 8 per 5 minuten en 100 per dag aan.
 */
create or replace function public.beheer_mail_klaarzetten(p_gesprek uuid, p_tekst text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare g public.mail_gesprekken; v_laatste public.mail_berichten; v_refs text;
begin
  if not privaat.is_beheerder() then
    raise exception 'Alleen voor het beheer.' using errcode = 'P0001', detail = 'geen_beheerder';
  end if;
  if char_length(btrim(coalesce(p_tekst, ''))) = 0 or char_length(p_tekst) > 20000 then
    raise exception 'Schrijf een antwoord van hooguit 20.000 tekens.' using errcode = 'P0001', detail = 'mail_tekst';
  end if;
  select * into g from public.mail_gesprekken where id = p_gesprek;
  if g.id is null then
    raise exception 'Dit gesprek bestaat niet.' using errcode = 'P0001', detail = 'gesprek_onbekend';
  end if;
  if (select count(*) from public.mail_berichten m where m.richting = 'uit' and m.map is null and m.aangemaakt_op > now() - interval '5 minutes') >= 8 then
    raise exception 'Je hebt net veel mail verstuurd. Wacht een paar minuten.' using errcode = 'P0001', detail = 'mail_rem';
  end if;
  if (select count(*) from public.mail_berichten m where m.richting = 'uit' and m.map is null and m.aangemaakt_op > now() - interval '1 day') >= 100 then
    raise exception 'Je hebt vandaag het maximum aantal mails verstuurd.' using errcode = 'P0001', detail = 'mail_rem';
  end if;
  select * into v_laatste from public.mail_berichten m where m.gesprek_id = g.id order by m.datum desc limit 1;
  select string_agg(m.message_id, ' ' order by m.datum) into v_refs
    from (select message_id, datum from public.mail_berichten where gesprek_id = g.id order by datum desc limit 10) m;
  return jsonb_build_object(
    'aan', g.email,
    'onderwerp', case when g.onderwerp ~* '^\s*(re|antw)\s*:' then g.onderwerp else left('Re: ' || g.onderwerp, 300) end,
    'in_reply_to', v_laatste.message_id,
    'references', v_refs
  );
end $$;
revoke execute on function public.beheer_mail_klaarzetten(uuid, text) from public, anon;
grant execute on function public.beheer_mail_klaarzetten(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 6. Opruimen: gesprekken twaalf maanden na het laatste bericht weg (voorstel plan 6-12, nog te bevestigen)
-- ---------------------------------------------------------------------------------------------
create or replace function privaat.mail_opruimen(p_termijn interval default interval '12 months')
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.mail_gesprekken g where g.laatste_op < now() - p_termijn;
  get diagnostics n = row_count;
  insert into privaat.mail_log (soort, aantal) values ('opruimen', n);
  delete from privaat.mail_log l where l.op < now() - interval '12 months';
  return n;
end $$;
revoke execute on function privaat.mail_opruimen(interval) from public, anon, authenticated;
select cron.schedule('naaldenraad-mail-opruimen', '27 3 * * *', $$select privaat.mail_opruimen()$$);

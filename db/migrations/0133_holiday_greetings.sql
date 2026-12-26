-- 0133: a greeting on every holiday, with a small bonus code (REQ-132, kit 0.85.0).
-- We buy devices, so the gift is a bonus on what we pay: a percent of one offer, with a cap. It is a bonus code (0033) with two
-- new rules: a percent, and once a person. Rewards here are tiers by devices sold, not points, so a greeting gives no points.
-- Backward compatible: the site before this one neither reads the new column nor calls the new functions. Tests: db/tests/27_growth.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ------------------------------------------------------------------ 1. bonus codes learn a percent
-- bps set: the code adds that percent of the devices' price, `cents` is the most it adds, and each person uses it once.
alter table app.bonus_code add column bps integer check (bps between 1 and 2000);
alter table app.bonus_code drop constraint bonus_code_code_check, drop constraint bonus_code_cents_check, drop constraint bonus_code_source_check;
alter table app.bonus_code add constraint bonus_code_code_check check (code ~ '^[A-Z0-9]{6,24}$'),
  add constraint bonus_code_cents_check check (cents > 0 and cents <= case when source = 'greeting' then 50000 else 20000 end),
  add constraint bonus_code_source_check check (source in ('game', 'manual', 'partner', 'comeback', 'rewards', 'greeting'));
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure, '^[A-Z0-9]{6,16}$', '^[A-Z0-9]{6,24}$');
select pg_temp.patch_fn('app.bonus_codes_list(jsonb)'::regprocedure, $o$'cents', cents,$o$, $n$'cents', cents, 'bps', bps,$n$);

create function app.bonus_worth(c app.bonus_code, p_devices bigint) returns integer
language sql immutable security definer set search_path = app, pg_temp as $$
  select case when c.bps is null then c.cents else least(c.cents, greatest(p_devices, 0) * c.bps / 10000)::integer end $$;
-- the same person: the same email address or the same phone number. An offer that was cancelled, declined or expired,
-- or a device that goes back to its seller, gave its code back.
create function app.bonus_used(p_code text, p_contact jsonb, p_sale uuid) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.sale s where s.bonus_code = p_code and s.id <> p_sale and s.status not in ('cancelled', 'declined', 'expired', 'return_due', 'returned')
    and (lower(s.contact ->> 'email') = lower(p_contact ->> 'email') or s.contact ->> 'phone' = p_contact ->> 'phone')) $$;

-- As 0033: one code an offer, the typed one first. A typed code counts on the day it was typed, so an offer we make later still has
-- it; the request a prize game writes by itself was not typed. The code's row is locked before the check, so two offers at once never both get it.
create or replace function app.sale_bonus_apply() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.bonus_code; v integer := 0; v_email text := lower(new.contact ->> 'email'); v_typed text; v_asked timestamptz;
begin
  if new.kind = 'bulk' or new.bonus_code is not null then return new; end if;
  select upper(l.bonus_code), case when l.form = 'game' then now() else l.created_at end into v_typed, v_asked from app.lead l where l.id = new.lead_id;
  for c in select * from app.bonus_code where uses < max_uses and expires_at > case when code = v_typed then v_asked else now() end and min_sale_cents <= new.offer_cents and (code = v_typed or (email is not null and email = v_email))
    order by (code = v_typed) desc, cents desc for update loop
    v := case when c.bps is not null and app.bonus_used(c.code, new.contact, new.id) then 0 else app.bonus_worth(c, new.offer_cents - new.bonus_cents) end;
    exit when v > 0;
  end loop;
  if v = 0 then return new; end if;
  update app.bonus_code set uses = uses + 1 where code = c.code;
  new.bonus_code := c.code; new.bonus_cents := new.bonus_cents + v; new.offer_cents := new.offer_cents + v;
  new.choices := new.choices || jsonb_build_object('bonus_code', c.code, 'bonus_code_cents', v, 'bonus_label', coalesce(c.label, 'Bonus code'));
  return new;
end $$;

-- An offer sent again after it ended keeps a percent code, which was typed in time, unless the person used it elsewhere.
create function app.sale_bonus_recheck() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.bonus_code; v integer := coalesce((new.choices ->> 'bonus_code_cents')::integer, 0);
begin
  select * into c from app.bonus_code where code = new.bonus_code for update;
  if c.bps is null or not app.bonus_used(c.code, new.contact, new.id) then return new; end if;
  new.bonus_code := null; new.bonus_cents := new.bonus_cents - v; new.offer_cents := new.offer_cents - v;
  new.choices := new.choices - array['bonus_code', 'bonus_code_cents', 'bonus_label'];
  return new;
end $$;
create trigger sale_bonus_recheck before update of status on app.sale for each row
  when (new.status = 'offered' and old.status in ('declined', 'expired') and new.bonus_code is not null) execute function app.sale_bonus_recheck();

-- A device worth less than was said: a percent code is then that percent of what was found.
select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure, '  v_total := coalesce(v_over, case when v_total = 0', $n$  if v_over is null and s.bonus_code is not null then
    update app.sale x set bonus_cents = x.bonus_cents - o.was + o.now, choices = x.choices || jsonb_build_object('bonus_code_cents', o.now)
      from (select b.was, least(b.was, app.bonus_worth(c, v_total)) as now from app.bonus_code c, (select coalesce((s.choices ->> 'bonus_code_cents')::integer, 0) as was) b where c.code = s.bonus_code and c.bps is not null) o
      where x.id = s.id and o.now < o.was;
    select * into s from app.sale where id = s.id;
  end if;
  v_total := coalesce(v_over, case when v_total = 0$n$);

-- ------------------------------------------------------------------ 2. the business's three functions
-- Everyone a campaign to "everyone who agreed to email" reaches, without staff and without a person we must not greet now: an open
-- dispute, money owed to us, or a device flagged on its IMEI check.
create function app.greeting_people() returns table (email text, name text)
language sql stable security definer set search_path = app, pg_temp as $$
  with held as (
    select lower(x.email) as email from app.sale s cross join lateral (select s.contact ->> 'email' as email union all select r.email from app.seller r where r.id = s.seller_id) x
     where exists (select 1 from app.dispute d where d.sale_id = s.id and d.status in ('open', 'submitted'))
        or exists (select 1 from app.payout y where y.sale_id = s.id and y.kind = 'correction' and y.amount_cents < 0 and y.status in ('due', 'ready', 'approved'))
        or exists (select 1 from app.sale_device v where v.sale_id = s.id and v.imei_check = 'flagged')
    union all select lower(l.email) from app.dispute d join app.lead l on l.id = d.lead_id where d.status in ('open', 'submitted'))
  select c.email, c.first_name from app.campaign_audience('all') c
   where c.email not like '%@agents.invalid' and not exists (select 1 from app.staff t where t.email = lower(c.email)) and not exists (select 1 from held h where h.email = lower(c.email)) $$;

create function app.greeting_code(p_code text, p_name text, p_bps integer, p_max_cents bigint, p_from timestamptz, p_until timestamptz) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.bonus_code (code, bps, cents, source, label, created_at, expires_at, max_uses) values (p_code, p_bps, p_max_cents, 'greeting', p_name, p_from, p_until, 1000000) on conflict (code) do nothing;
  return found; -- a code that is there already is not ours to promise
end $$;

-- no points in this business
create function app.greeting_points(p_email text, p_points integer, p_key text, p_note text) returns integer
language sql immutable security definer set search_path = app, pg_temp as $$ select 0 $$;

-- ------------------------------------------------------------------ 3. from the kit: sql/holiday-greetings.sql.tmpl, unchanged
-- A greeting on every holiday, with a small code and points (kit 0.85.0, REQ-132). After platform.sql.tmpl and
-- telephony.sql.tmpl (app.notification_outbox, app.contact_consent, app.email_suppression). No placeholders. Nothing is sent until the business turns
-- it on (app.greeting_settings.enabled) and its minute tick calls runGreetings (@almash/kit/greetings).
--   * 25 holidays with their words, their days to the end of 2036. Ramadan and Eid follow the calculated calendar; an Admin can
--     move a day by 7. Passover, Rosh Hashanah and Hanukkah are greeted the day before, as they begin at sunset.
--   * On the day, within the hours, one email a person: who agreed to marketing email of this business, and never one who
--     unsubscribed or whose address bounced. Who was not reached that day is skipped, never greeted late.
--   * A day of remembrance has the words only.
-- THE BUSINESS WRITES THREE FUNCTIONS FIRST, in the same migration, above this text (language plpgsql, or sql after its tables):
--   app.greeting_people() returns table (email text, name text)
--       its customers. The consent and suppression rules are added here; leave out staff, test accounts and anyone the
--       business must not greet now (money owed, an open complaint).
--   app.greeting_code(p_code text, p_name text, p_bps integer, p_max_cents bigint, p_from timestamptz, p_until timestamptz) returns boolean
--       makes one discount code: percent off with a cap, once a person, never added to another discount. False: not made. A
--       business with no codes returns false, and the greeting goes with the points or the words alone.
--   app.greeting_points(p_email text, p_points integer, p_key text, p_note text) returns integer
--       adds the points once per p_key and answers how many were added; 0 for someone without a profile, or a business with no
--       points. They must not count toward a tier, nor keep old points from lapsing.

create table app.greeting_holiday (
  code       text primary key check (code ~ '^[a-z][a-z0-9_]{1,30}$'),
  name       text not null check (char_length(btrim(name)) between 2 and 60),
  greeting   text not null check (char_length(btrim(greeting)) between 3 and 80),
  message    text not null check (char_length(btrim(message)) between 10 and 400),
  is_solemn  boolean not null default false,
  enabled    boolean not null default true,
  sort       integer not null
);
create table app.greeting_date (
  code    text not null references app.greeting_holiday (code) on delete cascade,
  on_date date not null,
  primary key (code, on_date)
);
create index greeting_date_day on app.greeting_date (on_date);
create table app.greeting_settings (
  id                 boolean primary key default true check (id),
  enabled            boolean not null default false,
  discount_bps       integer not null default 500 check (discount_bps between 0 and 2000),
  max_discount_cents bigint not null default 5000 check (max_discount_cents between 100 and 50000),
  valid_days         integer not null default 14 check (valid_days between 1 and 60),
  points             integer not null default 100 check (points between 0 and 1000),
  from_hour          integer not null default 10 check (from_hour between 6 and 20),
  until_hour         integer not null default 18 check (until_hour between 7 and 21),
  check (until_hour > from_hour)
);
insert into app.greeting_settings default values;
create table app.greeting_run (
  id         uuid primary key default gen_random_uuid(),
  code       text not null references app.greeting_holiday (code),
  on_date    date not null unique,
  offer      jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (code, on_date)
);
create table app.greeting_send (
  run_id  uuid not null references app.greeting_run (id) on delete cascade,
  email   text not null check (email = lower(btrim(email))),
  name    text,
  status  text not null default 'waiting' check (status in ('waiting', 'queued', 'skipped')),
  reason  text,
  points  integer,
  tries   integer not null default 0,
  at      timestamptz,
  primary key (run_id, email)
);
create index greeting_send_waiting on app.greeting_send (run_id) where status = 'waiting';

insert into app.greeting_holiday (code, name, greeting, message, is_solemn, sort) values
  ('new_year', 'New Year''s Day', 'Happy New Year', 'thank you for being part of our year. We wish you a safe, healthy and happy new one.', false, 1),
  ('christmas', 'Christmas Day', 'Merry Christmas', 'from all of us, we wish you a warm and peaceful Christmas with the people you love.', false, 2),
  ('boxing_day', 'Boxing Day', 'Merry Christmas and happy Boxing Day', 'from all of us, we hope your holidays are warm, restful and full of good company.', false, 3),
  ('eid_al_fitr', 'Eid al-Fitr', 'Eid Mubarak', 'to you and everyone celebrating Eid al-Fitr, we wish you a joyful day with family, friends and plenty of good food.', false, 4),
  ('eid_al_adha', 'Eid al-Adha', 'Eid Mubarak', 'to you and everyone celebrating Eid al-Adha, we wish you a blessed day with your family and community.', false, 5),
  ('ramadan', 'Ramadan', 'Ramadan Mubarak', 'to you and everyone observing Ramadan, we wish you a peaceful and blessed month.', false, 6),
  ('diwali', 'Diwali', 'Happy Diwali', 'to you and everyone celebrating, we wish you a festival full of light, sweets and family.', false, 7),
  ('lunar_new_year', 'Lunar New Year', 'Happy Lunar New Year', 'to you and everyone celebrating, we wish you health, luck and happiness in the new year.', false, 8),
  ('rosh_hashanah', 'Rosh Hashanah', 'Shana Tova', 'to you and everyone celebrating Rosh Hashanah, we wish you a sweet and happy new year.', false, 9),
  ('passover', 'Passover', 'Happy Passover', 'to you and everyone celebrating, we wish you a happy Passover around a full table.', false, 10),
  ('hanukkah', 'Hanukkah', 'Happy Hanukkah', 'to you and everyone lighting the first candle, we wish you eight bright and happy nights.', false, 11),
  ('easter', 'Easter Sunday', 'Happy Easter', 'to you and everyone celebrating, we wish you a bright and happy Easter with your family.', false, 12),
  ('vaisakhi', 'Vaisakhi', 'Happy Vaisakhi', 'to you and everyone celebrating, we wish you a joyful Vaisakhi with family and community.', false, 13),
  ('nowruz', 'Nowruz', 'Happy Nowruz', 'to you and everyone celebrating, we wish you a fresh start and a spring full of good days.', false, 14),
  ('family_day', 'Family Day', 'Happy Family Day', 'we hope you get to spend today with the people who matter most to you.', false, 15),
  ('victoria_day', 'Victoria Day', 'Happy Victoria Day', 'the long weekend is here. We wish you sunshine and an easy trip wherever you are going.', false, 16),
  ('canada_day', 'Canada Day', 'Happy Canada Day', 'from our team, we wish you a great day of fireworks, food and friends.', false, 17),
  ('civic_holiday', 'Civic Holiday', 'Happy August long weekend', 'we hope you have a restful long weekend and make the most of the summer.', false, 18),
  ('labour_day', 'Labour Day', 'Happy Labour Day', 'thank you for the work you do. We hope today is a day off well spent.', false, 19),
  ('thanksgiving', 'Thanksgiving', 'Happy Thanksgiving', 'we are thankful for you. We wish you a full table and a good long weekend.', false, 20),
  ('valentines_day', 'Valentine''s Day', 'Happy Valentine''s Day', 'we hope today brings you good company, wherever you spend it.', false, 21),
  ('mothers_day', 'Mother''s Day', 'Happy Mother''s Day', 'to every mother, and everyone who cares like one, thank you. We hope today is a special one.', false, 22),
  ('fathers_day', 'Father''s Day', 'Happy Father''s Day', 'to every father, and everyone who cares like one, thank you. We hope today is a good one.', false, 23),
  ('truth_reconciliation', 'National Day for Truth and Reconciliation', 'Today we reflect', 'on the National Day for Truth and Reconciliation we honour the children who never returned home, the survivors of residential schools, their families and their communities.', true, 24),
  ('remembrance_day', 'Remembrance Day', 'Lest we forget', 'today we remember everyone who served and everyone who gave their life for the peace we live in.', true, 25);

insert into app.greeting_date (code, on_date)
select v.code, d from (values
  ('new_year', '{2027-01-01,2028-01-01,2029-01-01,2030-01-01,2031-01-01,2032-01-01,2033-01-01,2034-01-01,2035-01-01,2036-01-01}'::date[]),
  ('lunar_new_year', '{2027-02-06,2028-01-26,2029-02-13,2030-02-03,2031-01-23,2032-02-11,2033-01-31,2034-02-19,2035-02-08,2036-01-28}'::date[]),
  ('valentines_day', '{2027-02-14,2028-02-14,2029-02-14,2030-02-14,2031-02-14,2032-02-14,2033-02-14,2034-02-14,2035-02-14,2036-02-14}'::date[]),
  ('family_day', '{2027-02-15,2028-02-21,2029-02-19,2030-02-18,2031-02-17,2032-02-16,2033-02-21,2034-02-20,2035-02-19,2036-02-18}'::date[]),
  ('ramadan', '{2027-02-08,2028-01-28,2029-01-16,2030-01-05,2030-12-26,2031-12-16,2032-12-04,2033-11-23,2034-11-12,2035-11-01,2036-10-21}'::date[]),
  ('eid_al_fitr', '{2027-03-09,2028-02-26,2029-02-14,2030-02-04,2031-01-24,2032-01-14,2033-01-03,2033-12-23,2034-12-12,2035-12-01,2036-11-19}'::date[]),
  ('nowruz', '{2027-03-20,2028-03-20,2029-03-20,2030-03-20,2031-03-20,2032-03-20,2033-03-20,2034-03-20,2035-03-20,2036-03-20}'::date[]),
  ('easter', '{2027-03-28,2028-04-16,2029-04-01,2030-04-21,2031-04-13,2032-03-28,2033-04-17,2034-04-09,2035-03-25,2036-04-13}'::date[]),
  ('vaisakhi', '{2027-04-14,2028-04-14,2029-04-14,2030-04-14,2031-04-14,2032-04-14,2033-04-14,2034-04-14,2035-04-14,2036-04-14}'::date[]),
  ('passover', '{2027-04-21,2028-04-10,2029-03-30,2030-04-17,2031-04-07,2032-03-26,2033-04-13,2034-04-03,2035-04-23,2036-04-11}'::date[]),
  ('mothers_day', '{2027-05-09,2028-05-14,2029-05-13,2030-05-12,2031-05-11,2032-05-09,2033-05-08,2034-05-14,2035-05-13,2036-05-11}'::date[]),
  ('victoria_day', '{2027-05-24,2028-05-22,2029-05-21,2030-05-20,2031-05-19,2032-05-24,2033-05-23,2034-05-22,2035-05-21,2036-05-19}'::date[]),
  ('eid_al_adha', '{2027-05-16,2028-05-05,2029-04-24,2030-04-13,2031-04-02,2032-03-22,2033-03-12,2034-03-01,2035-02-19,2036-02-08}'::date[]),
  ('fathers_day', '{2027-06-20,2028-06-18,2029-06-17,2030-06-16,2031-06-15,2032-06-20,2033-06-19,2034-06-18,2035-06-17,2036-06-15}'::date[]),
  ('canada_day', '{2027-07-01,2028-07-01,2029-07-01,2030-07-01,2031-07-01,2032-07-01,2033-07-01,2034-07-01,2035-07-01,2036-07-01}'::date[]),
  ('civic_holiday', '{2027-08-02,2028-08-07,2029-08-06,2030-08-05,2031-08-04,2032-08-02,2033-08-01,2034-08-07,2035-08-06,2036-08-04}'::date[]),
  ('labour_day', '{2027-09-06,2028-09-04,2029-09-03,2030-09-02,2031-09-01,2032-09-06,2033-09-05,2034-09-04,2035-09-03,2036-09-01}'::date[]),
  ('rosh_hashanah', '{2027-10-01,2028-09-20,2029-09-09,2030-09-27,2031-09-17,2032-09-05,2033-09-23,2034-09-13,2035-10-03,2036-09-21}'::date[]),
  ('truth_reconciliation', '{2027-09-30,2028-09-30,2029-09-30,2030-09-30,2031-09-30,2032-09-30,2033-09-30,2034-09-30,2035-09-30,2036-09-30}'::date[]),
  ('thanksgiving', '{2027-10-11,2028-10-09,2029-10-08,2030-10-14,2031-10-13,2032-10-11,2033-10-10,2034-10-09,2035-10-08,2036-10-13}'::date[]),
  ('diwali', '{2027-10-29,2028-10-17,2029-11-05,2030-10-26,2031-11-14,2032-11-02,2033-10-22,2034-11-10,2035-10-30,2036-10-19}'::date[]),
  ('remembrance_day', '{2027-11-11,2028-11-11,2029-11-11,2030-11-11,2031-11-11,2032-11-11,2033-11-11,2034-11-11,2035-11-11,2036-11-11}'::date[]),
  ('hanukkah', '{2027-12-24,2028-12-12,2029-12-01,2030-12-20,2031-12-09,2032-11-27,2033-12-16,2034-12-06,2035-12-25,2036-12-13}'::date[]),
  ('christmas', '{2027-12-25,2028-12-25,2029-12-25,2030-12-25,2031-12-25,2032-12-25,2033-12-25,2034-12-25,2035-12-25,2036-12-25}'::date[]),
  ('boxing_day', '{2026-12-26,2027-12-26,2028-12-26,2029-12-26,2030-12-26,2031-12-26,2032-12-26,2033-12-26,2034-12-26,2035-12-26,2036-12-26}'::date[])
) v(code, days), unnest(v.days) d;

do $$
declare t text;
begin
  foreach t in array array['greeting_holiday', 'greeting_date', 'greeting_settings', 'greeting_run', 'greeting_send'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
    execute format('grant select on app.%I to service_role', t);
  end loop;
end $$;

-- one database is one business. The newest answer counts; an implied one (an enquiry, not a tick) holds for 6 months (CASL); an address that unsubscribed,
-- bounced or complained gets nothing
create index if not exists contact_consent_newest_email on app.contact_consent (lower(btrim(email)), at desc) where channel = 'email';
create function app.greeting_may(p_email text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select c.status = 'granted' and (c.basis = 'express' or c.at > now() - interval '6 months') from app.contact_consent c
                    where lower(btrim(c.email)) = lower(btrim(p_email)) and c.channel = 'email' and (c.basis <> 'transactional' or c.status = 'withdrawn') order by c.at desc, c.id desc limit 1), false)
     and not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_email)))
$$;

-- what is off is off at once: nobody still waiting is greeted
create function app.greeting_open(p_now timestamptz default now()) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  s app.greeting_settings := (select x from app.greeting_settings x);
  v_day date := (p_now at time zone 'America/Toronto')::date;
  v_hour integer := extract(hour from p_now at time zone 'America/Toronto');
  h app.greeting_holiday;
  v_run uuid; v_code text; v_ends date; v_offer jsonb := '{}'; n integer;
begin
  perform pg_advisory_xact_lock(hashtext('app.greeting_open'));
  update app.greeting_send w set status = 'skipped', at = p_now, reason = case when r.on_date < v_day or v_hour >= s.until_hour then 'the holiday was over' else 'switched off' end
    from app.greeting_run r join app.greeting_holiday x on x.code = r.code
   where r.id = w.run_id and w.status = 'waiting' and (r.on_date < v_day or v_hour >= s.until_hour or not s.enabled or not x.enabled);
  -- an email held back (the day's sending limit, a switch) never leaves after its day
  update app.notification_outbox o set status = 'suppressed', last_error = 'the holiday was over'
   where o.template = 'holiday_greeting' and o.status = 'queued' and (o.created_at at time zone 'America/Toronto')::date < v_day;
  if not s.enabled then return 'off'; end if;
  if v_hour < s.from_hour or v_hour >= s.until_hour then return 'outside the hours'; end if;
  select x.* into h from app.greeting_date d join app.greeting_holiday x on x.code = d.code
   where d.on_date = v_day and x.enabled order by x.is_solemn desc, x.sort limit 1; -- a day of remembrance always wins
  if h.code is null then return 'no holiday'; end if;
  -- one a day, and one a holiday: a day moved after its email went does not send it again
  if exists (select 1 from app.greeting_run r where r.on_date = v_day or (r.code = h.code and r.on_date > v_day - 20)) then return 'open'; end if;
  if not h.is_solemn and s.discount_bps > 0 then
    v_ends := v_day + s.valid_days;
    v_code := upper(replace(h.code, '_', '')) || 'GIFT' || to_char(v_day, 'YY');
    -- a holiday that falls twice in one year (Eid in 2033) carries its month the second time
    if exists (select 1 from app.greeting_run r where r.offer ->> 'code' = v_code) then v_code := v_code || to_char(v_day, 'MM'); end if;
    if app.greeting_code(v_code, h.name || ' greeting', s.discount_bps, s.max_discount_cents, p_now, ((v_ends + 1)::timestamp at time zone 'America/Toronto')) then
      v_offer := jsonb_build_object('code', v_code, 'bps', s.discount_bps, 'max_cents', s.max_discount_cents, 'ends_on', v_ends);
    end if;
  end if;
  insert into app.greeting_run (code, on_date, offer, created_at) values (h.code, v_day, v_offer, p_now) returning id into v_run;
  insert into app.greeting_send (run_id, email, name)
  select distinct on (lower(btrim(p.email))) v_run, lower(btrim(p.email)), left(split_part(btrim(coalesce(p.name, '')), ' ', 1), 60)
    from app.greeting_people() p where app.greeting_may(p.email) order by lower(btrim(p.email)), p.name;
  get diagnostics n = row_count;
  return h.code || ': ' || n;
end $$;

-- points that could not be added never stop the greeting: the email then does not name them
create function app.greeting_gift(p_email text, p_points integer, p_key text, p_note text) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  return coalesce(app.greeting_points(p_email, p_points, p_key, p_note), 0);
exception when others then
  raise warning 'greeting points: %', sqlerrm;
  return 0;
end $$;

-- the next people of today's greeting, each with their points added and all the email says. The site writes each email and hands
-- it to greeting_queue. A run that stops in between is taken up again.
create function app.greeting_next(p_limit integer default 25, p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  s app.greeting_settings := (select x from app.greeting_settings x);
  w record; v_out jsonb := '[]';
begin
  for w in select q.run_id, q.email, q.name, q.points, r.code, r.on_date, r.offer, h.name as holiday, h.greeting, h.message, h.is_solemn
             from app.greeting_send q join app.greeting_run r on r.id = q.run_id join app.greeting_holiday h on h.code = r.code
            where q.status = 'waiting' and r.on_date = (p_now at time zone 'America/Toronto')::date and h.enabled and s.enabled
            order by q.tries, q.email limit least(greatest(p_limit, 1), 200) for update of q skip locked loop
    if not app.greeting_may(w.email) then
      update app.greeting_send set status = 'skipped', reason = 'unsubscribed or not to be emailed', at = p_now where run_id = w.run_id and email = w.email;
      continue;
    end if;
    if w.points is null then
      w.points := case when w.is_solemn or s.points = 0 then 0
        else app.greeting_gift(w.email, s.points, 'greeting:' || w.code || ':' || w.on_date || ':' || md5(w.email), w.holiday || ': a gift') end;
      update app.greeting_send set points = w.points where run_id = w.run_id and email = w.email;
    end if;
    -- one whose email keeps failing goes behind the others
    update app.greeting_send set tries = tries + 1 where run_id = w.run_id and email = w.email;
    v_out := v_out || jsonb_build_object('run_id', w.run_id, 'email', w.email, 'name', w.name,
      'holiday', w.holiday, 'greeting', w.greeting, 'message', w.message, 'solemn', w.is_solemn, 'points', w.points, 'offer', w.offer);
  end loop;
  return v_out;
end $$;

-- the email goes in the outbox and the person is marked in one step, so nobody gets two. False: already greeted, or too late.
create function app.greeting_queue(p_run uuid, p_email text, p_subject text, p_html text, p_text text, p_unsubscribe text, p_now timestamptz default now()) returns boolean
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.greeting_send set status = 'queued', at = p_now where run_id = p_run and email = p_email and status = 'waiting';
  if not found then return false; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, created_at)
  values (p_email, p_subject, p_html, p_text, 'marketing', 'holiday_greeting', p_unsubscribe, p_now);
  return true;
end $$;

-- ------------------------------------------------------------------ Admin. The site checks that the caller is an Admin.
create function app.greeting_list() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', (select to_jsonb(s) - 'id' from app.greeting_settings s),
    'rows', (select jsonb_agg(jsonb_build_object('code', h.code, 'name', h.name, 'greeting', h.greeting, 'message', h.message, 'solemn', h.is_solemn, 'enabled', h.enabled,
                      'next_on', n.d, 'last', (select jsonb_build_object('on', r.on_date, 'people', count(w.*), 'queued', count(w.*) filter (where w.status = 'queued'))
                                                 from app.greeting_run r left join app.greeting_send w on w.run_id = r.id where r.code = h.code group by r.id order by r.on_date desc limit 1))
                    order by n.d nulls last, h.sort)
               from app.greeting_holiday h left join lateral (select min(d.on_date) as d from app.greeting_date d
                 where d.code = h.code and d.on_date >= (now() at time zone 'America/Toronto')::date) n on true))
$$;

create function app.greeting_save(p jsonb) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_code text := p ->> 'code';
  v_today date := (now() at time zone 'America/Toronto')::date;
  v_next date; v_new date := nullif(p ->> 'next_on', '')::date;
begin
  if v_code is null then
    update app.greeting_settings set enabled = coalesce((p ->> 'enabled')::boolean, enabled), discount_bps = coalesce((p ->> 'discount_bps')::integer, discount_bps),
      max_discount_cents = coalesce((p ->> 'max_discount_cents')::bigint, max_discount_cents), valid_days = coalesce((p ->> 'valid_days')::integer, valid_days),
      points = coalesce((p ->> 'points')::integer, points);
    return;
  end if;
  if not exists (select 1 from app.greeting_holiday where code = v_code) then raise exception 'Holiday not found' using errcode = 'P0002'; end if;
  select min(on_date) into v_next from app.greeting_date where code = v_code and on_date >= v_today;
  if v_new is not null and v_new is distinct from v_next then
    if v_next is null or abs(v_new - v_next) > 7 or v_new < v_today then raise exception 'Move the day by 7 days at most, not into the past' using errcode = '22023'; end if;
    update app.greeting_date set on_date = v_new where code = v_code and on_date = v_next;
  end if;
  update app.greeting_holiday set enabled = coalesce((p ->> 'enabled')::boolean, enabled), greeting = coalesce(nullif(btrim(p ->> 'greeting'), ''), greeting),
    message = coalesce(nullif(btrim(p ->> 'message'), ''), message) where code = v_code;
end $$;

revoke all on function app.greeting_may(text), app.greeting_open(timestamptz), app.greeting_next(integer, timestamptz), app.greeting_queue(uuid, text, text, text, text, text, timestamptz),
  app.greeting_list(), app.greeting_save(jsonb), app.greeting_people(), app.greeting_code(text, text, integer, bigint, timestamptz, timestamptz), app.greeting_points(text, integer, text, text), app.greeting_gift(text, integer, text, text) from public, anon, authenticated;
grant execute on function app.greeting_may(text), app.greeting_open(timestamptz), app.greeting_next(integer, timestamptz), app.greeting_queue(uuid, text, text, text, text, text, timestamptz),
  app.greeting_list(), app.greeting_save(jsonb), app.greeting_people(), app.greeting_code(text, text, integer, bigint, timestamptz, timestamptz), app.greeting_points(text, integer, text, text), app.greeting_gift(text, integer, text, text) to service_role;

-- ------------------------------------------------------------------ 4. sending
insert into app.notification_type (code, audience, category, label) values ('holiday_greeting', 'seller', 'marketing', 'Holiday greeting');
-- An email that arrives already written is ready to go: no template fills it later.
create or replace function app.notification_outbox_template() returns trigger language plpgsql set search_path = '' as $$
begin
  new.template := coalesce(new.template, new.code);
  if new.code is null and new.html <> '' then
    new.code := (select t.code from app.notification_type t where t.code = new.template);
    new.rendered_at := coalesce(new.rendered_at, now());
  end if;
  return new;
end $$;

-- Why no greeting may go out now, or null. The mailing address and the marketing switches are the business's own settings.
create function app.greeting_block() returns text
language sql stable security definer set search_path = app, pg_temp as $$
  select case when btrim(app.setting_text('company_address', '')) = '' then 'address'
    when app.setting_num('marketing_per_day', 90) <= 0 or app.setting_num('email_daily_cap', 500) <= 0 or not app.setting_bool('email_ses_enabled', true)
      or not (select t.enabled from app.notification_type t where t.code = 'holiday_greeting') then 'marketing' end $$;
-- How many greetings may still be written today. -1: none may go, and one still waiting to leave is stopped. Greetings take at most
-- half of the day's email limit and stay inside the day's limit for marketing.
create function app.greeting_room(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_from timestamptz := date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto'; n_greet integer; n_other integer;
begin
  if app.greeting_block() is not null then
    update app.notification_outbox set status = 'suppressed', last_error = 'marketing email is off' where template = 'holiday_greeting' and status = 'queued';
    return -1;
  end if;
  if not (select g.enabled from app.greeting_settings g) or not exists (select 1 from app.greeting_date where on_date = (p_now at time zone 'America/Toronto')::date) then return 0; end if;
  select count(*) filter (where o.template = 'holiday_greeting' and o.created_at >= v_from), count(*) filter (where o.template is distinct from 'holiday_greeting' and o.send_after >= v_from and o.send_after < v_from + interval '1 day')
    into n_greet, n_other from app.notification_outbox o where o.category = 'marketing' and o.status in ('queued', 'sent') and (o.created_at >= v_from or o.send_after >= v_from);
  return greatest(least(app.setting_num('email_daily_cap', 500)::integer / 2 - n_greet, app.setting_num('marketing_per_day', 90)::integer - n_greet - n_other), 0);
end $$;
-- A day that is full (a holiday) moves a "still have that device?" email to the next day: before, that email was lost.
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$      continue when (select count(*) from app.notification_outbox where category = 'marketing' and created_at > now() - interval '1 day') >= app.setting_num('marketing_per_day', 90);
$o$, '');
select pg_temp.patch_fn('app.growth_tick()'::regprocedure, $o$      if q.step = '1w' then update$o$, $n$      exit when (select count(*) from app.notification_outbox where category = 'marketing' and created_at > now() - interval '1 day') >= app.setting_num('marketing_per_day', 90);
      if q.step = '1w' then update$n$);

-- A deleted account keeps no address in the list of who was greeted.
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  delete from app.seller_link where seller_id = p_seller;$o$, $n$  delete from app.seller_link where seller_id = p_seller;
  delete from app.greeting_send where email in (select lower(btrim(e)) from unnest(app.seller_emails(p_seller)) e);$n$);

-- ------------------------------------------------------------------ 5. Admin changes it, Sales reads it
create function app.greetings_read(p jsonb) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select app.greeting_list() || jsonb_build_object('block', app.greeting_block(), 'people', (select count(distinct lower(g.email)) from app.greeting_people() g where app.greeting_may(g.email))) $$;
create function app.greeting_change(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_old jsonb;
begin
  if concat(p ->> 'greeting', p ->> 'message') ~ '[\u2014\u2013]' then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
  v_old := case when p ->> 'code' is null then (select to_jsonb(s) - 'id' from app.greeting_settings s)
    else (select to_jsonb(h) || jsonb_build_object('next_on', (select min(d.on_date) from app.greeting_date d where d.code = h.code and d.on_date >= (now() at time zone 'America/Toronto')::date)) from app.greeting_holiday h where h.code = p ->> 'code') end;
  begin
    perform app.greeting_save(p);
  exception
    when check_violation then raise exception 'Check the numbers and the words: one of them is too small, too large, too short or too long.' using errcode = 'P0001';
    when sqlstate '22023' or no_data_found then raise exception '%.', sqlerrm using errcode = 'P0001';
  end;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'greeting_save', coalesce(p ->> 'code', 'gift'), jsonb_build_object('old', v_old, 'new', p));
  return jsonb_build_object('ok', true);
end $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('admin_do:greeting_save', 'app.greeting_change', null, null),
  ('staff_read:greetings_read', 'app.greetings_read', array['sales'], 'This is for Sales and administrators.');

revoke all on function app.bonus_worth(app.bonus_code, bigint), app.bonus_used(text, jsonb, uuid), app.sale_bonus_recheck(), app.greeting_block(), app.greeting_room(timestamptz), app.greetings_read(jsonb), app.greeting_change(jsonb) from public, anon, authenticated;
grant execute on function app.greeting_room(timestamptz) to service_role;
-- here the website reads tables only through functions
revoke select on app.greeting_holiday, app.greeting_date, app.greeting_settings, app.greeting_run, app.greeting_send from service_role;

-- Off as shipped: a text STOP is kept at the hub only and does not reach this business yet. A later migration switches it on.
update app.greeting_settings set points = 0 where id;

update app.schema_marker set version = 133, applied_at = now();

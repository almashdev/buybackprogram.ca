-- BuyBack 0033 (release 3, part 2): growth. Reviews asked for after a payout and shown only when real; bonus codes that add to an offer;
-- the lead-capture prize games (the prize is drawn here, never in the browser); referral partners with their links
-- and commissions; marketing campaigns and comeback emails through the consent rules.
-- Ported from CarmaCars 0146_review_requests, 1870_r35gaps4_review_preask, 2002_r36s_reviews_everywhere, 0069, 0081,
-- 0100 (games), 0164_referral_partners, 0583_email_volume and 2520, 2521 (campaigns). Changed: a prize or a code is a
-- bonus added to what we pay (money goes out); a partner earns per paid sale; amounts are settings, none is fixed in code.

-- ---------------------------------------------------------------- reviews
create table app.review (
  id           uuid primary key default gen_random_uuid(),
  sale_id      uuid not null unique references app.sale (id) on delete cascade,
  seller_id    uuid references app.seller (id) on delete set null,
  model_id     uuid references app.device_model (id) on delete set null,
  rating       integer not null check (rating between 1 and 5),
  body         text not null check (length(body) between 10 and 2000),
  display_name text not null,
  province     text,
  status       text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  hidden_reason text,
  decided_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz
);
create index review_seller on app.review (seller_id);
create index review_model on app.review (model_id, published_at desc) where status = 'published';
create index review_decided_by on app.review (decided_by);
alter table app.sale add column review_asked_at timestamptz, add column review_reminded_at timestamptz;
insert into app.setting (key, value, label, grp, is_public) values
  ('review_request_days', '3', 'Days after a payout before the seller is asked for a review (0 never asks)', 'reviews', false),
  ('review_reminder_days', '7', 'Days after the request before the one reminder', 'reviews', false),
  ('seo_rating_min_reviews', '5', 'Published reviews needed before star ratings appear in search markup', 'reviews', false),
  ('google_review_url', '""', 'Link to leave a Google review (offered after a seller reviews us here; empty hides it)', 'reviews', true);
insert into app.notification_type (code, audience, category, label) values
  ('review_request', 'seller', 'transactional', 'Review request'), ('review_reminder', 'seller', 'transactional', 'Review reminder'), ('staff_review_received', 'staff', 'staff', 'Review received');

-- A seller reviews their own paid sale, once. It is shown as written after a staff member has looked at it; staff
-- cannot change the words, and hiding one needs a reason that stays in the audit log.
create function app.review_submit(p_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.sale; x app.seller; v_rating integer := (p ->> 'rating')::integer; v_body text := trim(coalesce(p ->> 'body', '')); v_id uuid;
begin
  select * into s from app.sale where token = p_token and length(p_token) >= 32;
  if s.id is null or s.status not in ('paid_out', 'closed') then raise exception 'A review can be left once your sale is paid.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.review where sale_id = s.id) then raise exception 'You have already reviewed this sale. Thank you.' using errcode = 'P0001'; end if;
  if v_rating is null or v_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5 stars.' using errcode = 'P0001'; end if;
  if length(v_body) < 10 then raise exception 'Tell us a little more: at least a sentence.' using errcode = 'P0001'; end if;
  select * into x from app.seller where id = s.seller_id;
  insert into app.review (sale_id, seller_id, model_id, rating, body, display_name, province)
  values (s.id, s.seller_id, (select model_id from app.sale_device where sale_id = s.id order by n limit 1), v_rating, left(v_body, 2000),
    initcap(app.first_name(x.name)) || coalesce(' ' || upper(left(nullif(split_part(trim(coalesce(x.name, '')), ' ', array_length(string_to_array(trim(coalesce(x.name, '')), ' '), 1)), ''), 1)) || '.', ''), nullif(x.address ->> 'province', ''))
  returning id into v_id;
  perform app.notify_staff('staff_review_received', array['sales'], app.sale_vars(s) || jsonb_build_object('rating', v_rating::text, 'review_text', left(v_body, 600)), 'A seller left a ' || v_rating || ' star review', '/staff/reviews', case when v_rating <= 2 then 'urgent' else 'normal' end, 'review:' || v_id);
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true, 'google_url', case when v_rating >= 4 then nullif(app.setting_text('google_review_url', ''), '') end);
end $$;
create function app.review_decide(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_publish boolean := coalesce((p ->> 'publish')::boolean, false);
begin
  if not v_publish and nullif(trim(p ->> 'reason'), '') is null then raise exception 'Reason is required to hide a review. A low rating is not a reason: hide only abuse, private details or a review of the wrong business.' using errcode = 'P0001'; end if;
  update app.review set status = case when v_publish then 'published' else 'hidden' end, published_at = case when v_publish then now() end, hidden_reason = case when v_publish then null else left(trim(p ->> 'reason'), 300) end, decided_by = app.staff_now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That review was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, case when v_publish then 'review_published' else 'review_hidden' end, p ->> 'id', jsonb_build_object('reason', p ->> 'reason'));
  perform app.live_bump(array['reviews']);
  return jsonb_build_object('ok', true);
end $$;
create function app.reviews_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating, 'body', r.body, 'display_name', r.display_name, 'status', r.status, 'hidden_reason', r.hidden_reason, 'created_at', r.created_at,
      'sale_id', r.sale_id, 'sale_code', (select code from app.sale where id = r.sale_id), 'model', (select name from app.device_model where id = r.model_id)) order by (r.status = 'pending') desc, r.created_at desc), '[]'::jsonb) from (select * from app.review order by created_at desc limit 300) r),
    'stats', (select jsonb_build_object('published', count(*) filter (where status = 'published'), 'pending', count(*) filter (where status = 'pending'), 'hidden', count(*) filter (where status = 'hidden'),
      'average', round(avg(rating) filter (where status = 'published'), 2), 'asked', (select count(*) from app.sale where review_asked_at is not null)) from app.review)) $$;
-- Published reviews for the public pages: for one model, or all. The count and the rating are for the same set (a
-- model's page rates that model only); the rating is given only from the set minimum.
create function app.reviews_public(p_model text, p_limit integer) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with r as (select rv.*, m.name model_name from app.review rv left join app.device_model m on m.id = rv.model_id where rv.status = 'published' and (p_model is null or m.slug = p_model)),
    a as (select count(*) n, round(avg(rating), 1) avg from r)
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('rating', rating, 'body', body, 'name', display_name, 'province', province, 'date', published_at::date, 'model', model_name) order by published_at desc), '[]'::jsonb) from (select * from r order by published_at desc limit least(greatest(p_limit, 1), 50)) x),
    'count', (select n from a), 'average', case when (select n from a) >= app.setting_num('seo_rating_min_reviews', 5) then (select avg from a) end) $$;

-- ---------------------------------------------------------------- bonus codes (the mirror of promo codes: they add to what we pay)
create table app.bonus_code (
  code        text primary key check (code ~ '^[A-Z0-9]{6,16}$'),
  cents       integer not null check (cents > 0 and cents <= 20000),
  min_sale_cents integer not null default 0,
  source      text not null check (source in ('game', 'manual', 'partner', 'comeback')),
  label       text,
  email       text,
  expires_at  timestamptz not null,
  max_uses    integer not null default 1 check (max_uses >= 1),
  uses        integer not null default 0,
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  reminded_at timestamptz
);
create index bonus_code_email on app.bonus_code (email) where email is not null;
create index bonus_code_created_by on app.bonus_code (created_by);
alter table app.sale add column bonus_code text references app.bonus_code (code) on delete set null;
create index sale_bonus_code on app.sale (bonus_code);
alter table app.lead add column bonus_code text;
create function app.bonus_code_new(p_cents integer, p_min integer, p_source text, p_email text, p_days integer, p_label text) returns text
language plpgsql security definer set search_path = app, pg_temp as $$
declare v text; a text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
begin
  loop
    select string_agg(substr(a, 1 + floor(random() * length(a))::integer, 1), '') into v from generate_series(1, 8);
    exit when not exists (select 1 from app.bonus_code where code = v);
  end loop;
  insert into app.bonus_code (code, cents, min_sale_cents, source, email, expires_at, label, created_by) values (v, p_cents, greatest(p_min, 0), p_source, nullif(lower(trim(p_email)), ''), now() + make_interval(days => greatest(p_days, 1)), p_label, app.staff_now());
  return v;
end $$;
-- A code is used when an offer is made: the seller's own unused code (by the email on the request), or the code typed
-- on the request. The bonus is added to the offer once; a cancelled, declined or expired offer gives the code back.
create function app.sale_bonus_apply() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.bonus_code; v_email text := lower(new.contact ->> 'email'); v_typed text := (select upper(l.bonus_code) from app.lead l where l.id = new.lead_id);
begin
  if new.kind = 'bulk' or new.bonus_code is not null then return new; end if;
  select * into c from app.bonus_code where uses < max_uses and expires_at > now() and min_sale_cents <= new.offer_cents and (code = v_typed or (email is not null and email = v_email))
  order by (code = v_typed) desc, cents desc limit 1 for update;
  if c.code is null then return new; end if;
  update app.bonus_code set uses = uses + 1 where code = c.code;
  new.bonus_code := c.code; new.bonus_cents := new.bonus_cents + c.cents; new.offer_cents := new.offer_cents + c.cents;
  new.choices := new.choices || jsonb_build_object('bonus_code', c.code, 'bonus_code_cents', c.cents, 'bonus_label', coalesce(c.label, 'Bonus code'));
  return new;
end $$;
create trigger sale_bonus_apply before insert on app.sale for each row execute function app.sale_bonus_apply();
create function app.sale_bonus_release() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.status in ('cancelled', 'declined', 'expired') and old.status not in ('cancelled', 'declined', 'expired') and new.bonus_code is not null then
    update app.bonus_code set uses = greatest(uses - 1, 0) where code = new.bonus_code;
  elsif new.status = 'offered' and old.status in ('declined', 'expired') and new.bonus_code is not null then
    update app.bonus_code set uses = uses + 1 where code = new.bonus_code and uses < max_uses and expires_at > now();
  end if;
  return new;
end $$;
create trigger sale_bonus_release after update of status on app.sale for each row execute function app.sale_bonus_release();
create function app.bonus_code_make(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v text;
begin
  if (p ->> 'cents')::integer is null or (p ->> 'cents')::integer not between 100 and 20000 then raise exception 'A bonus is between $1 and $200.' using errcode = 'P0001'; end if;
  v := app.bonus_code_new((p ->> 'cents')::integer, coalesce((p ->> 'min_sale_cents')::integer, 0), 'manual', p ->> 'email', coalesce((p ->> 'days')::integer, 30), nullif(trim(p ->> 'label'), ''));
  if coalesce((p ->> 'max_uses')::integer, 1) > 1 then update app.bonus_code set max_uses = least((p ->> 'max_uses')::integer, 100000) where code = v; end if;
  return jsonb_build_object('ok', true, 'code', v);
end $$;
create function app.bonus_codes_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'cents', cents, 'min_sale_cents', min_sale_cents, 'source', source, 'label', label, 'has_email', email is not null, 'expires_at', expires_at, 'uses', uses, 'max_uses', max_uses, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
  from (select * from app.bonus_code order by created_at desc limit 300) c $$;

-- ---------------------------------------------------------------- prize games (lead capture)
create table app.game_prize (
  id        text primary key check (id ~ '^[a-z][a-z0-9_]{1,29}$'),
  label     text not null,
  short     text not null,
  cents     integer not null check (cents >= 0),
  min_sale_cents integer not null default 0,
  weight    integer not null check (weight >= 0),
  active    boolean not null default true
);
insert into app.game_prize (id, label, short, cents, min_sale_cents, weight) values
  ('bonus_5', '$5 extra on your sale', '$5 extra', 500, 5000, 60), ('bonus_10', '$10 extra on your sale', '$10 extra', 1000, 10000, 30), ('bonus_20', '$20 extra on a sale of $300 or more', '$20 extra', 2000, 30000, 10);
create table app.game_play (
  token      text primary key check (token ~ '^[0-9a-f]{64}$'),
  visitor    text,
  kind       text not null,
  prize_id   text not null references app.game_prize (id),
  played_at  timestamptz not null default now(),
  claimed_at timestamptz,
  email      text,
  code       text references app.bonus_code (code) on delete set null,
  lead_id    uuid references app.lead (id) on delete set null,
  ip_key     text
);
create index game_play_prize on app.game_play (prize_id);
create index game_play_code on app.game_play (code);
create index game_play_lead on app.game_play (lead_id);
create index game_play_visitor on app.game_play (visitor, played_at desc);
create index game_play_email on app.game_play (email) where email is not null;
alter table app.lead drop constraint lead_kind_check;
alter table app.lead add constraint lead_kind_check check (kind in ('sell', 'bulk', 'contact', 'ask_us', 'call', 'buy', 'game', 'chat', 'partner'));
insert into app.setting (key, value, label, grp, is_public) values
  ('game_enabled', 'true', 'Show the prize game to visitors', 'games', true),
  ('game_pages', '2', 'Page views before the game may show', 'games', true),
  ('game_seconds', '25', 'Seconds on the site before the game may show', 'games', true),
  ('game_exit_intent', 'true', 'Also show the game when the visitor moves to leave', 'games', true),
  ('game_per_visit', '1', 'Most times the game shows in one visit', 'games', true),
  ('game_reshow_days', '14', 'Days before the game shows again after it was closed', 'games', true),
  ('game_code_days', '14', 'Days a prize code stays good', 'games', false),
  ('game_replay_days', '90', 'Days before the same person may win a new code', 'games', false);
insert into app.notification_type (code, audience, category, label) values
  ('game_code', 'seller', 'transactional', 'Prize code'), ('game_code_reminder', 'seller', 'marketing', 'Prize code ending soon');
-- What the browser needs to decide when to show the game. No prize is in it.
create function app.game_cfg() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', app.setting_bool('game_enabled', true) and exists (select 1 from app.game_prize where active and weight > 0), 'pages', app.setting_num('game_pages', 2), 'seconds', app.setting_num('game_seconds', 25),
    'exit', app.setting_bool('game_exit_intent', true), 'per_visit', app.setting_num('game_per_visit', 1), 'reshow_days', app.setting_num('game_reshow_days', 14)) $$;
-- Start a play: the database draws the prize by weight and keeps it under a token. A visitor keeps the prize they
-- already drew for the code's lifetime, so reloading never improves it.
create function app.game_start(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_visitor text := left(p ->> 'visitor', 64); g app.game_play; z app.game_prize; v_token text; v_pick numeric; v_days integer := greatest(app.setting_num('game_code_days', 14)::integer, 1);
begin
  if not (app.game_cfg() ->> 'on')::boolean then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  if v_visitor is null or length(v_visitor) < 8 then return jsonb_build_object('ok', false, 'reason', 'visitor'); end if;
  select * into g from app.game_play where visitor = v_visitor and played_at > now() - make_interval(days => v_days) order by played_at desc limit 1;
  if g.token is not null and g.claimed_at is not null then return jsonb_build_object('ok', false, 'reason', 'claimed'); end if;
  if g.token is null then
    if (select count(*) from app.game_play where ip_key = p ->> 'ip_key' and played_at > now() - interval '1 day') >= 20 then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
    select random() * sum(weight) into v_pick from app.game_prize where active and weight > 0;
    select x.* into z from (select gp.*, sum(weight) over (order by id) run from app.game_prize gp where active and weight > 0) x where x.run >= v_pick order by x.run limit 1;
    v_token := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex');
    insert into app.game_play (token, visitor, kind, prize_id, ip_key) values (v_token, v_visitor, coalesce(nullif(p ->> 'kind', ''), 'wheel'), z.id, left(p ->> 'ip_key', 64)) returning * into g;
  end if;
  select * into z from app.game_prize where id = g.prize_id;
  return jsonb_build_object('ok', true, 'token', g.token, 'prize', jsonb_build_object('id', z.id, 'label', z.label, 'short', z.short),
    'slots', (select jsonb_agg(short order by id) from app.game_prize where active and weight > 0));
end $$;
-- Claim the prize: an email address turns the play into a code, a lead for Sales and an email with the code.
create function app.game_claim(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare g app.game_play; z app.game_prize; v_email text := nullif(lower(trim(p ->> 'email')), ''); v_code text; v_lead uuid; v_days integer := greatest(app.setting_num('game_code_days', 14)::integer, 1);
begin
  select * into g from app.game_play where token = p ->> 'token' for update;
  if g.token is null or g.played_at < now() - make_interval(days => v_days) then raise exception 'This game has ended. Reload the page to play again.' using errcode = 'P0001'; end if;
  if g.claimed_at is not null then raise exception 'This prize has already been claimed.' using errcode = 'P0001'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'Enter your email address so we can send your code.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.game_play where email = v_email and claimed_at > now() - make_interval(days => greatest(app.setting_num('game_replay_days', 90)::integer, 1))) then
    raise exception 'A prize code was already sent to this address. Check your inbox: it is still good until its last day.' using errcode = 'P0001';
  end if;
  select * into z from app.game_prize where id = g.prize_id;
  v_code := app.bonus_code_new(z.cents, z.min_sale_cents, 'game', v_email, v_days, z.label);
  insert into app.lead (name, email, source, brand_id, kind, form, visitor, consent_marketing, intent_score, intent_level, first_reply_due_at, next_step, message, bonus_code, path)
  values (left(nullif(trim(p ->> 'first_name'), ''), 80), v_email, 'prize game', 'buyback', 'game', 'game', g.visitor, coalesce((p ->> 'marketing')::boolean, false), 25, 'cold', now() + make_interval(mins => app.setting_num('first_reply_minutes', 120)::integer),
    'Won a prize code: offer a quote', 'Won: ' || z.label, v_code, left(p ->> 'path', 300)) returning id into v_lead;
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (v_email, 'buyback', 'email', 'granted', case when coalesce((p ->> 'marketing')::boolean, false) then 'express' else 'implied' end);
  update app.game_play set claimed_at = now(), email = v_email, code = v_code, lead_id = v_lead where token = g.token;
  perform app.notify('game_code', v_email, jsonb_build_object('first_name', app.first_name(p ->> 'first_name'), 'prize_label', z.label, 'bonus_code', v_code, 'code_valid_until', app.day_text(now() + make_interval(days => v_days)),
    'min_sale', case when z.min_sale_cents > 0 then app.money(z.min_sale_cents) else '' end, 'has_min_sale', z.min_sale_cents > 0), 'game-code:' || g.token);
  perform app.emit('game.claimed', 'lead', v_lead::text, jsonb_build_object('prize', z.id), 'A visitor won a prize code', '/staff/leads/' || v_lead);
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'code', v_code, 'label', z.label, 'valid_until', now() + make_interval(days => v_days));
end $$;
create function app.games_admin(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('prizes', (select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'short', short, 'cents', cents, 'min_sale_cents', min_sale_cents, 'weight', weight, 'active', active,
      'odds_pct', case when active then round(100.0 * weight / nullif((select sum(weight) from app.game_prize where active), 0), 1) end) order by id) from app.game_prize),
    'stats', (select jsonb_build_object('plays_30d', count(*) filter (where played_at > now() - interval '30 days'), 'claims_30d', count(*) filter (where claimed_at > now() - interval '30 days'),
      'codes_used', (select count(*) from app.sale where bonus_code in (select code from app.bonus_code where source = 'game')), 'bonus_paid_cents', (select coalesce(sum(c.cents), 0) from app.sale s join app.bonus_code c on c.code = s.bonus_code where c.source = 'game' and s.status in ('paid_out', 'closed'))) from app.game_play)) $$;
create function app.game_prize_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if (p ->> 'cents')::integer not between 100 and 20000 then raise exception 'A prize is between $1 and $200.' using errcode = 'P0001'; end if;
  if (p ->> 'weight')::integer not between 0 and 1000 then raise exception 'The weight is between 0 and 1000.' using errcode = 'P0001'; end if;
  update app.game_prize set cents = (p ->> 'cents')::integer, min_sale_cents = greatest(coalesce((p ->> 'min_sale_cents')::integer, 0), 0), weight = (p ->> 'weight')::integer, active = coalesce((p ->> 'active')::boolean, true),
    short = app.money((p ->> 'cents')::integer) || ' extra',
    label = app.money((p ->> 'cents')::integer) || ' extra on ' || case when coalesce((p ->> 'min_sale_cents')::integer, 0) > 0 then 'a sale of ' || app.money((p ->> 'min_sale_cents')::integer) || ' or more' else 'your sale' end where id = p ->> 'id';
  if not found then raise exception 'That prize was not found.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- referral partners (repair shops, carriers' dealers, community groups)
create table app.partner (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  contact_email text,
  commission_cents integer not null default 0 check (commission_cents between 0 and 20000),
  active      boolean not null default true,
  token       text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  created_at  timestamptz not null default now()
);
alter table app.lead add column partner_id uuid references app.partner (id) on delete set null;
create index lead_partner on app.lead (partner_id);
create table app.partner_earning (
  id          uuid primary key default gen_random_uuid(),
  partner_id  uuid not null references app.partner (id) on delete cascade,
  sale_id     uuid not null unique references app.sale (id) on delete cascade,
  cents       integer not null,
  earned_at   timestamptz not null default now(),
  paid_at     timestamptz,
  paid_ref    text
);
create index partner_earning_partner on app.partner_earning (partner_id, earned_at desc);
insert into app.setting (key, value, label, grp, is_public) values ('partner_default_commission_cents', '0', 'Commission a new referral partner earns for each paid sale, in cents (set per partner)', 'partners', false);
-- A lead that arrived through a partner link (?ref=<slug>, kept by the site for 30 days) is tied to the partner.
create function app.lead_partner_tag() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if new.partner_id is null and nullif(new.utm ->> 'ref', '') is not null then
    select id into new.partner_id from app.partner where slug = lower(new.utm ->> 'ref') and active;
    if new.partner_id is not null and new.source = 'website' then new.source := 'partner'; end if;
  end if;
  return new;
end $$;
create trigger lead_partner_tag before insert on app.lead for each row execute function app.lead_partner_tag();
-- A paid sale that came from a partner's lead earns the partner their commission, once.
create function app.partner_earn() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v_partner app.partner;
begin
  if new.status = 'paid_out' and old.status is distinct from 'paid_out' then
    select pt.* into v_partner from app.lead l join app.partner pt on pt.id = l.partner_id where l.id = new.lead_id and pt.active;
    if v_partner.id is not null and v_partner.commission_cents > 0 then
      insert into app.partner_earning (partner_id, sale_id, cents) values (v_partner.id, new.id, v_partner.commission_cents * new.quantity) on conflict (sale_id) do nothing;
    end if;
  end if;
  return new;
end $$;
create trigger partner_earn after update of status on app.sale for each row execute function app.partner_earn();
create function app.partner_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid; v_slug text := coalesce(nullif(lower(trim(p ->> 'slug')), ''), trim(both '-' from regexp_replace(lower(trim(p ->> 'name')), '[^a-z0-9]+', '-', 'g')));
begin
  if coalesce(length(trim(p ->> 'name')), 0) < 2 then raise exception 'Partner name is required.' using errcode = 'P0001'; end if;
  if v_slug !~ '^[a-z0-9][a-z0-9-]{2,39}$' then raise exception 'The link name needs 3 to 40 letters, digits or dashes.' using errcode = 'P0001'; end if;
  insert into app.partner (name, slug, contact_email, commission_cents, active) values (trim(p ->> 'name'), v_slug, nullif(lower(trim(p ->> 'contact_email')), ''), coalesce((p ->> 'commission_cents')::integer, app.setting_num('partner_default_commission_cents', 0)::integer), coalesce((p ->> 'active')::boolean, true))
  on conflict (slug) do update set name = excluded.name, contact_email = excluded.contact_email, commission_cents = excluded.commission_cents, active = excluded.active returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
create function app.partner_pay(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  if nullif(trim(p ->> 'reference'), '') is null then raise exception 'The payment reference is required.' using errcode = 'P0001'; end if;
  update app.partner_earning set paid_at = now(), paid_ref = left(trim(p ->> 'reference'), 80) where partner_id = (p ->> 'id')::uuid and paid_at is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nothing is owed to this partner.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
create function app.partners_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', pt.id, 'name', pt.name, 'slug', pt.slug, 'contact_email', pt.contact_email, 'commission_cents', pt.commission_cents, 'active', pt.active, 'token', pt.token,
    'leads', (select count(*) from app.lead l where l.partner_id = pt.id), 'sales_paid', (select count(*) from app.partner_earning e where e.partner_id = pt.id),
    'owed_cents', (select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is null), 'paid_cents', (select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is not null)) order by pt.name), '[]'::jsonb)
  from app.partner pt $$;
-- The partner's own page (private link): their link, what it brought and what they earned. No seller details.
create function app.partner_portal(p_token text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('name', pt.name, 'slug', pt.slug, 'commission_cents', pt.commission_cents, 'active', pt.active,
    'leads_30d', (select count(*) from app.lead l where l.partner_id = pt.id and l.created_at > now() - interval '30 days'), 'leads', (select count(*) from app.lead l where l.partner_id = pt.id),
    'owed_cents', (select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is null), 'paid_cents', (select coalesce(sum(cents), 0) from app.partner_earning e where e.partner_id = pt.id and e.paid_at is not null),
    'earnings', (select coalesce(jsonb_agg(jsonb_build_object('at', e.earned_at, 'cents', e.cents, 'paid_at', e.paid_at, 'device', (select d.model_name from app.sale_device d where d.sale_id = e.sale_id order by d.n limit 1)) order by e.earned_at desc), '[]'::jsonb)
      from (select * from app.partner_earning where partner_id = pt.id order by earned_at desc limit 100) e))
  from app.partner pt where pt.token = p_token and length(p_token) >= 32 $$;

-- ---------------------------------------------------------------- campaigns and comeback emails (marketing: consent, pacing, one-click unsubscribe)
create table app.campaign (
  id          uuid primary key default gen_random_uuid(),
  subject     text not null check (length(subject) between 5 and 70),
  heading     text not null,
  body        text not null check (length(body) between 20 and 4000),
  button_label text,
  button_path text check (button_path ~ '^/[A-Za-z0-9/_#?=&-]*$'),
  audience    text not null check (audience in ('all', 'sellers', 'leads_no_sale')),
  status      text not null default 'draft' check (status in ('draft', 'sending', 'sent')),
  created_by  uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  queued      integer not null default 0
);
create index campaign_created_by on app.campaign (created_by);
alter table app.quote add column comeback_1w_at timestamptz, add column comeback_1m_at timestamptz;
insert into app.notification_type (code, audience, category, label) values
  ('marketing_campaign', 'seller', 'marketing', 'Campaign'), ('comeback_1w', 'seller', 'marketing', 'Comeback, one week'), ('comeback_1m', 'seller', 'marketing', 'Comeback, one month');
insert into app.setting (key, value, label, grp, is_public) values
  ('comeback_enabled', 'true', 'Send "still have that device?" emails one week and one month after a quote that did not become a sale', 'email', false),
  ('marketing_per_day', '90', 'Most marketing emails queued in one day (the Resend free plan sends 100 a day)', 'email', false);
create function app.campaign_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  if (p ->> 'subject') ~ '[\u2014\u2013]' or (p ->> 'body') ~ '[\u2014\u2013]' then raise exception 'Use a comma or a full stop instead of a long dash.' using errcode = 'P0001'; end if;
  insert into app.campaign (subject, heading, body, button_label, button_path, audience, created_by)
  values (trim(p ->> 'subject'), coalesce(nullif(trim(p ->> 'heading'), ''), trim(p ->> 'subject')), trim(p ->> 'body'), nullif(trim(p ->> 'button_label'), ''), coalesce(nullif(trim(p ->> 'button_path'), ''), '/#estimator'), coalesce(nullif(p ->> 'audience', ''), 'all'), app.staff_now()) returning id into v;
  return jsonb_build_object('ok', true, 'id', v);
exception when check_violation then raise exception 'Check the subject (5 to 70 characters), the text (20 characters or more) and the button link (a page of this site).' using errcode = 'P0001';
end $$;
create function app.campaign_audience(p_audience text) returns table (email text, first_name text) language sql stable security definer set search_path = app, pg_temp as $$
  select distinct on (e) e, app.first_name(n) from (
    select x.email e, x.name n from app.seller x where x.deleted_at is null and p_audience in ('all', 'sellers')
    union all select l.email, l.name from app.lead l where l.email is not null and l.status <> 'spam' and p_audience in ('all', 'leads_no_sale') and not exists (select 1 from app.sale s where s.lead_id = l.id and s.accepted_at is not null)) q
  where app.may_market_email(e) $$;
-- Queue a campaign for everyone who may get marketing, paced by the day's cap (the rest go on the following days).
create function app.campaign_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare c app.campaign; n integer;
begin
  select * into c from app.campaign where id = (p ->> 'id')::uuid for update;
  if c.id is null or c.status <> 'draft' then raise exception 'That campaign is not a draft.' using errcode = 'P0001'; end if;
  with a as (select email, first_name, row_number() over (order by email) rn from app.campaign_audience(c.audience)),
    q as (select app.notify('marketing_campaign', a.email, jsonb_build_object('first_name', a.first_name, 'subject', c.subject, 'heading', c.heading, 'message', c.body, 'has_button', c.button_label is not null, 'button_label', coalesce(c.button_label, ''),
      'button_url', 'https://buybackprogram.ca' || coalesce(c.button_path, '/')), 'campaign:' || c.id || ':' || a.email) id, a.rn from a)
  select count(id) into n from q;
  -- pacing: beyond the day's cap, each further block of recipients waits one more day
  update app.notification_outbox o set send_after = now() + make_interval(days => ((x.rn - 1) / greatest(app.setting_num('marketing_per_day', 90)::integer, 1))::integer)
  from (select dedupe_key, row_number() over (order by to_address) rn from app.notification_outbox where dedupe_key like 'campaign:' || c.id || ':%') x where o.dedupe_key = x.dedupe_key;
  update app.campaign set status = 'sent', sent_at = now(), queued = n where id = c.id;
  perform app.emit('campaign.sent', 'campaign', c.id::text, jsonb_build_object('queued', n), 'Campaign queued for ' || n || ' people: ' || c.subject, '/admin/growth');
  return jsonb_build_object('ok', true, 'queued', n);
end $$;
create function app.campaigns_list(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'subject', subject, 'audience', audience, 'status', status, 'created_at', created_at, 'sent_at', sent_at, 'queued', queued,
      'sent', (select count(*) from app.notification_outbox o where o.dedupe_key like 'campaign:' || c.id || ':%' and o.status = 'sent')) order by created_at desc), '[]'::jsonb) from app.campaign c),
    'reach', jsonb_build_object('all', (select count(*) from app.campaign_audience('all')), 'sellers', (select count(*) from app.campaign_audience('sellers')), 'leads_no_sale', (select count(*) from app.campaign_audience('leads_no_sale'))),
    'per_day', app.setting_num('marketing_per_day', 90)) $$;
-- Comeback: a quote shown to someone who gave their email, with no sale since. One email after a week, one after a
-- month, each with today's price for the same device. Only with consent on record; never after an unsubscribe.
create function app.growth_tick() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare q record; s app.sale; c record; n_cb integer := 0; n_rev integer := 0; n_code integer := 0; v_price integer; v_days integer := app.setting_num('review_request_days', 3)::integer;
begin
  if app.setting_bool('comeback_enabled', true) then
    for q in select qt.*, m.name model_name, m.slug, g.label condition_label, coalesce(qt.contact_email, (select l.email from app.lead l where l.quote_id = qt.id limit 1)) to_email,
        (select l.name from app.lead l where l.quote_id = qt.id limit 1) to_name, case when qt.comeback_1w_at is null then '1w' else '1m' end step
      from app.quote qt join app.device_model m on m.id = qt.model_id join app.condition_grade g on g.id = qt.condition
      where ((qt.comeback_1w_at is null and qt.created_at < now() - interval '7 days') or (qt.comeback_1w_at is not null and qt.comeback_1m_at is null and qt.created_at < now() - interval '30 days'))
        and qt.created_at > now() - interval '45 days' limit 200 loop
      if q.step = '1w' then update app.quote set comeback_1w_at = now() where id = q.id; else update app.quote set comeback_1m_at = now() where id = q.id; end if;
      continue when q.to_email is null or not app.may_market_email(q.to_email);
      continue when exists (select 1 from app.sale x join app.lead l on l.id = x.lead_id where l.email = q.to_email and x.created_at > q.created_at);
      continue when (select count(*) from app.notification_outbox where category = 'marketing' and created_at > now() - interval '1 day') >= app.setting_num('marketing_per_day', 90);
      select pc.price_cents into v_price from app.price_current(q.model_id, q.storage, q.condition) pc;
      continue when v_price is null;
      perform app.notify('comeback_' || q.step, q.to_email, jsonb_build_object('first_name', app.first_name(q.to_name), 'device_name', q.model_name, 'storage', q.storage, 'condition_label', q.condition_label, 'quote_price', app.money(v_price), 'model_slug', q.slug), 'comeback:' || q.step || ':' || q.id);
      n_cb := n_cb + 1;
    end loop;
  end if;
  -- review request: once, some days after the payout; held when the payout came back, the device was repriced down
  -- after inspection, the seller wrote in the last three days, or the account was deleted. One reminder, then never again.
  if v_days > 0 then
    for s in select x.* from app.sale x where x.status in ('paid_out', 'closed') and x.kind <> 'walk_in' and x.review_asked_at is null and x.paid_at < now() - make_interval(days => v_days) and x.paid_at > now() - interval '60 days'
        and not exists (select 1 from app.review r where r.sale_id = x.id) and not exists (select 1 from app.payout y where y.sale_id = x.id and y.status = 'failed')
        and coalesce(x.final_cents, x.offer_cents) >= x.offer_cents
        and not exists (select 1 from app.sale_message mm where mm.sale_id = x.id and mm.sender = 'seller' and mm.at > now() - interval '3 days') limit 100 loop
      update app.sale set review_asked_at = now() where id = s.id;
      continue when app.sale_email(s) is null;
      perform app.notify('review_request', app.sale_email(s), app.sale_vars(s), 'review-request:' || s.id);
      n_rev := n_rev + 1;
    end loop;
    for s in select x.* from app.sale x where x.review_asked_at < now() - make_interval(days => greatest(app.setting_num('review_reminder_days', 7)::integer, 1)) and x.review_reminded_at is null and x.review_asked_at > now() - interval '60 days'
        and not exists (select 1 from app.review r where r.sale_id = x.id) limit 100 loop
      update app.sale set review_reminded_at = now() where id = s.id;
      continue when app.sale_email(s) is null;
      perform app.notify('review_reminder', app.sale_email(s), app.sale_vars(s), 'review-reminder:' || s.id);
    end loop;
  end if;
  -- a prize code three days from its last day, not used yet: one reminder (marketing: only with consent)
  for c in select * from app.bonus_code where source = 'game' and email is not null and uses = 0 and reminded_at is null and expires_at between now() and now() + interval '3 days' limit 100 loop
    update app.bonus_code set reminded_at = now() where code = c.code;
    continue when not app.may_market_email(c.email);
    perform app.notify('game_code_reminder', c.email, jsonb_build_object('prize_label', coalesce(c.label, 'bonus'), 'bonus_code', c.code, 'code_valid_until', app.day_text(c.expires_at)), 'game-code-reminder:' || c.code);
    n_code := n_code + 1;
  end loop;
  return jsonb_build_object('comeback', n_cb, 'review_requests', n_rev, 'code_reminders', n_code);
end $$;

do $$
declare t text;
begin
  foreach t in array array['review', 'bonus_code', 'game_prize', 'game_play', 'partner', 'partner_earning', 'campaign'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated', t);
  end loop;
end $$;


-- What the seller notices say in the account.
update app.notification_type t set notice_title = v.title, notice_body = v.body, notice_link = v.link from (values
  ('review_request', 'How did we do?', 'Tell other sellers how selling your {device_name} went. It takes a minute.', '/account/sales/{sale_id}'),
  ('review_reminder', 'A minute for a review?', 'Your review of the sale of your {device_name} helps other sellers choose.', '/account/sales/{sale_id}'),
  ('game_code', 'Your prize code', '{prize_label}. Code {bonus_code}, good until {code_valid_until}.', '/account')
) as v(code, title, body, link) where t.code = v.code;

-- The door: reviews and bonus codes for Sales and Admin; games, partners and campaigns are Admin pages (admin tier).
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$  if (p_name like 'bulk%' or p_name = 'business_list')$o$,
  $n$  if (p_name like 'review%' or p_name like 'bonus%') and v_role not in ('admin', 'sales') then raise exception 'This is for Sales and administrators.' using errcode = '42501'; end if;
  if (p_name like 'bulk%' or p_name = 'business_list')$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'staff_read:business_list' then return app.business_list(p);$o$,
  $n$    when 'staff_read:business_list' then return app.business_list(p);
    when 'staff_read:reviews_list' then return app.reviews_list(p);
    when 'staff_do:review_decide' then return app.review_decide(p);
    when 'staff_read:bonus_codes_list' then return app.bonus_codes_list(p);
    when 'staff_do:bonus_code_make' then return app.bonus_code_make(p);
    when 'admin_read:games_admin' then return app.games_admin(p);
    when 'admin_do:game_prize_save' then return app.game_prize_save(p);
    when 'admin_read:partners_list' then return app.partners_list(p);
    when 'admin_do:partner_save' then return app.partner_save(p);
    when 'admin_do:partner_pay' then return app.partner_pay(p);
    when 'admin_read:campaigns_list' then return app.campaigns_list(p);
    when 'admin_do:campaign_save' then return app.campaign_save(p);
    when 'admin_do:campaign_send' then return app.campaign_send(p);$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
    and p.proname in ('review_submit', 'review_decide', 'reviews_list', 'reviews_public', 'bonus_code_new', 'sale_bonus_apply', 'sale_bonus_release', 'bonus_code_make', 'bonus_codes_list', 'game_cfg', 'game_start', 'game_claim',
      'games_admin', 'game_prize_save', 'lead_partner_tag', 'partner_earn', 'partner_save', 'partner_pay', 'partners_list', 'partner_portal', 'campaign_save', 'campaign_audience', 'campaign_send', 'campaigns_list', 'growth_tick') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;
grant execute on function app.review_submit(text, jsonb), app.reviews_public(text, integer), app.game_cfg(), app.game_start(jsonb), app.game_claim(jsonb), app.partner_portal(text), app.growth_tick() to service_role;

-- A sell request may carry a bonus code typed on the form (or filled from a prize won on the same device).
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$value_cents, intent_score, intent_level, first_reply_due_at, next_step, dedupe_key)$o$,
  $n$value_cents, intent_score, intent_level, first_reply_due_at, next_step, dedupe_key, bonus_code)$n$);
select pg_temp.patch_fn('app.lead_capture(jsonb)'::regprocedure,
  $o$'Call first, then email the offer' else 'Email the offer' end, v_dedupe)$o$,
  $n$'Call first, then email the offer' else 'Email the offer' end, v_dedupe, case when upper(p ->> 'bonus_code') ~ '^[A-Z0-9]{6,16}$' then upper(p ->> 'bonus_code') end)$n$);

-- My bonus codes: the codes made for this seller's email that are still good.
create function app.seller_bonus_codes(p_seller uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'cents', c.cents, 'label', c.label, 'min_sale_cents', c.min_sale_cents, 'expires_at', c.expires_at) order by c.expires_at), '[]'::jsonb)
  from app.bonus_code c join app.seller x on x.email = c.email where x.id = p_seller and c.uses < c.max_uses and c.expires_at > now() $$;
revoke all on function app.seller_bonus_codes(uuid) from public, anon, authenticated;
grant execute on function app.seller_bonus_codes(uuid) to service_role;

update app.schema_marker set version = 33, applied_at = now();

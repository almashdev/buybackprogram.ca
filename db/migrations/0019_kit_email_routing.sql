-- BuyBack 0019: email routed by category (@almash/kit 0.1.2, sql/upgrade-email-routing.sql.tmpl), for a database made
-- before that kit. Transactional and staff mail leave through Amazon SES; marketing leaves through Resend only and
-- always carries its unsubscribe link. An unsubscribe now stops marketing only: receipts and sale emails still go.
-- BuyBack's own app.email_suppress returned nothing; the kit's returns a count, so the old one is dropped first.
drop function app.email_suppress(text, text);
--
alter table app.notification_outbox add column if not exists template text;
update app.notification_outbox set status = 'failed', last_error = 'marketing mail needs an unsubscribe link' where category = 'marketing' and unsubscribe_url is null and status = 'queued';
do $$
declare c record;
begin
  -- the old category check, whatever it was named
  for c in select conname from pg_constraint where conrelid = 'app.notification_outbox'::regclass and contype = 'c'
            and pg_get_constraintdef(oid) like '%category%transactional%' and conname <> 'notification_outbox_category_check' loop
    execute format('alter table app.notification_outbox drop constraint %I', c.conname);
  end loop;
  alter table app.notification_outbox drop constraint if exists notification_outbox_category_check;
  alter table app.notification_outbox add constraint notification_outbox_category_check check (category in ('transactional', 'booking', 'payment', 'account', 'staff', 'owner', 'order', 'marketing'));
  if not exists (select 1 from pg_constraint where conrelid = 'app.notification_outbox'::regclass and conname = 'notification_outbox_provider_check') then
    alter table app.notification_outbox add constraint notification_outbox_provider_check check (provider is null or provider in ('ses', 'resend')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'app.notification_outbox'::regclass and conname = 'notification_outbox_marketing_not_ses') then
    -- not valid: marketing sent through SES before this rule stays in the history; no new row may say so
    alter table app.notification_outbox add constraint notification_outbox_marketing_not_ses check (not (category = 'marketing' and provider = 'ses')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'app.notification_outbox'::regclass and conname = 'notification_outbox_marketing_unsubscribe') then
    alter table app.notification_outbox add constraint notification_outbox_marketing_unsubscribe check (category <> 'marketing' or unsubscribe_url is not null) not valid;
  end if;
end $$;
create or replace function app.email_may_send(p_address text, p_category text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select not exists (select 1 from app.email_suppression s where s.address = lower(btrim(p_address)) and (s.reason in ('bounce', 'complaint') or p_category = 'marketing')) $$;
create or replace function app.notification_outbox_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'queued' and not app.email_may_send(new.to_address, new.category) then new.status := 'suppressed'; end if;
  return new;
end $$;
revoke all on function app.notification_outbox_guard() from public, anon, authenticated;
drop trigger if exists notification_outbox_guard on app.notification_outbox;
create trigger notification_outbox_guard before insert or update of status, to_address, category on app.notification_outbox for each row execute function app.notification_outbox_guard();
create or replace function app.email_suppress(p_address text, p_reason text default 'unsubscribe') returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_address text := lower(btrim(coalesce(p_address, ''))); v_n integer;
begin
  if v_address !~ '^[^@[:space:]]+@[^@[:space:]]+$' then raise exception 'That is not an email address.' using errcode = '22023'; end if;
  if p_reason not in ('bounce', 'complaint', 'unsubscribe') then raise exception 'Unknown reason.' using errcode = '22023'; end if;
  insert into app.email_suppression (address, reason) values (v_address, p_reason)
  on conflict (address) do update set reason = excluded.reason where app.email_suppression.reason = 'unsubscribe' and excluded.reason <> 'unsubscribe';
  with u as (
    update app.notification_outbox set status = 'suppressed'
     where status = 'queued' and lower(btrim(to_address)) = v_address and (category = 'marketing' or p_reason <> 'unsubscribe') returning 1
  ) select count(*)::integer into v_n from u;
  return v_n;
end $$;
revoke all on function app.email_may_send(text, text), app.email_suppress(text, text) from public, anon, authenticated;
grant execute on function app.email_may_send(text, text), app.email_suppress(text, text) to service_role;
update app.notification_outbox o set status = 'suppressed'
 where o.status = 'queued' and exists (select 1 from app.email_suppression s where s.address = lower(btrim(o.to_address)) and (s.reason in ('bounce', 'complaint') or o.category = 'marketing'));

-- BuyBack's side of the same rule.
-- Queueing no longer decides suppression itself: the outbox guard does, by category. A marketing row is queued with
-- a placeholder unsubscribe link, which the server replaces with the signed link when it renders the email.
create or replace function app.notify(p_code text, p_to text, p_vars jsonb, p_dedupe text default null) returns uuid
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_type app.notification_type; v_id uuid; v_to text := lower(trim(p_to));
begin
  select * into v_type from app.notification_type where code = p_code;
  if v_type.code is null then raise exception 'Unknown email %', p_code; end if;
  if not v_type.enabled or v_to is null or v_to = '' then return null; end if;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, code, vars, dedupe_key, unsubscribe_url)
  values (v_to, '', '', '', v_type.category, p_code, coalesce(p_vars, '{}'::jsonb), p_dedupe, case when v_type.category = 'marketing' then 'https://buybackprogram.ca/unsubscribe/pending' end)
  on conflict (dedupe_key) do nothing returning id into v_id;
  return v_id;
end $$;
create or replace function app.outbox_rendered(p jsonb) returns void
language sql security definer set search_path = app, pg_temp as $$
  update app.notification_outbox set subject = p ->> 'subject', html = p ->> 'html', body_text = p ->> 'text', from_address = p ->> 'from', reply_to = p ->> 'reply_to',
    unsubscribe_url = case when category = 'marketing' then coalesce(p ->> 'unsubscribe_url', unsubscribe_url) else p ->> 'unsubscribe_url' end, rendered_at = now() where id = (p ->> 'id')::uuid and rendered_at is null $$;
-- The sender reads who gets nothing at all (bounce, complaint) apart from who gets no marketing (unsubscribed).
create or replace function app.outbox_due(p_limit integer) returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_address, 'subject', subject, 'html', html, 'text', body_text, 'category', category, 'attempts', attempts,
        'unsubscribeUrl', unsubscribe_url, 'replyTo', reply_to, 'from', from_address)), '[]'::jsonb)
      from (select * from app.notification_outbox where status = 'queued' and rendered_at is not null and send_after <= now() order by send_after limit least(p_limit, 100)) o),
    'suppressed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason in ('bounce', 'complaint') and address in (select to_address from app.notification_outbox where status = 'queued')),
    'unsubscribed', (select coalesce(jsonb_agg(address), '[]'::jsonb) from app.email_suppression where reason = 'unsubscribe' and address in (select to_address from app.notification_outbox where status = 'queued')),
    'sent_today', (select jsonb_build_object('ses', count(*) filter (where provider = 'ses'), 'resend', count(*) filter (where provider = 'resend'))
      from app.notification_outbox where sent_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'daily_cap', app.setting_num('email_daily_cap', 500), 'ses_enabled', app.setting_bool('email_ses_enabled', true),
    'resend_daily_cap', app.setting_num('email_resend_daily_cap', 100),
    'quiet_from', app.setting_num('quiet_from_hour', 21), 'quiet_until', app.setting_num('quiet_until_hour', 8)) $$;
insert into app.setting (key, value, label, grp, is_public) values ('email_resend_daily_cap', '100', 'Marketing emails a day through Resend (the free plan allows 100)', 'email', false);
-- One-click unsubscribe: BuyBack marketing email only. The consent record is kept and the address joins the list the
-- sender reads; transactional email about a request or a sale still goes.
create or replace function app.unsubscribe_email(p_address text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  insert into app.contact_consent (email, brand_id, channel, status, basis) values (lower(trim(p_address)), 'buyback', 'email', 'withdrawn', 'express');
  perform app.email_suppress(p_address, 'unsubscribe');
end $$;
-- Marketing may go to an address unless it bounced, complained or unsubscribed, and only with consent on record.
create or replace function app.may_market_email(p_address text) returns boolean
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select status = 'granted' and (basis = 'express' or at > now() - interval '6 months')
    from app.contact_consent where email = lower(trim(p_address)) and brand_id = 'buyback' and channel = 'email' order by at desc, id desc limit 1), false)
    and app.email_may_send(p_address, 'marketing') $$;
update app.schema_marker set version = 19, applied_at = now();

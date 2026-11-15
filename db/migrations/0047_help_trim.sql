-- Release 4, part 3: "Stuck?" help on staff pages and nightly storage trimming.
--   * Stuck? help: when a person has been on one staff page for a while without finishing, or a form refused them a
--     few times, a small panel offers the guide section, the assistant and a bug report. Thresholds are settings.
--   * Storage trimming: old rows nobody reads again are removed nightly (sent email bodies after 13 months, used codes
--     and previews, client errors after 90 days, usage days after 25 months), and the run is logged.
-- From CarmaCars 0510 (stuck help) and 0076 (CPU and storage), adapted.

insert into app.setting (key, value, label, grp, is_public) values
  ('stuck_help_on', 'true', 'Offer help when someone seems stuck on a staff page', 'staff', false),
  ('stuck_idle_minutes', '4', 'Minutes on one staff page with an unfinished form before help is offered', 'staff', false),
  ('stuck_errors', '2', 'Refused tries on one page before help is offered', 'staff', false),
  ('email_body_keep_months', '13', 'Months a sent email keeps its full text (the record of who got what stays)', 'risk', false);

create function app.stuck_settings(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('on', app.setting_bool('stuck_help_on', true), 'idle_minutes', app.setting_num('stuck_idle_minutes', 4), 'errors', app.setting_num('stuck_errors', 2)) $$;

create function app.trim_storage() returns jsonb
language plpgsql security definer set search_path = app as $$
declare n_mail integer; n_codes integer; n_prev integer; n_err integer; n_use integer; n_seen integer;
begin
  with x as (update app.notification_outbox set html = '', body_text = '' where status in ('sent', 'suppressed', 'failed') and created_at < now() - make_interval(months => greatest(app.setting_num('email_body_keep_months', 13)::integer, 1)) and (html <> '' or body_text <> '') returning 1)
  select count(*) into n_mail from x;
  with x as (delete from app.seller_phone_code where created_at < now() - interval '30 days' returning 1) select count(*) into n_codes from x;
  with x as (delete from app.oauth_code where expires_at < now() - interval '1 day' returning 1), y as (delete from app.api_preview where created_at < now() - interval '7 days' returning 1)
  select (select count(*) from x) + (select count(*) from y) into n_prev;
  with x as (delete from app.client_error where at < now() - interval '90 days' returning 1) select count(*) into n_err from x;
  with x as (delete from app.usage_day where day < app.today_toronto() - interval '25 months' returning 1) select count(*) into n_use from x;
  with x as (delete from app.meta_seen where at < now() - interval '30 days' returning 1) select count(*) into n_seen from x;
  insert into app.audit_log (actor, action, subject, detail) values ('system', 'trim_storage', 'nightly', jsonb_build_object('email_bodies', n_mail, 'codes', n_codes, 'previews', n_prev, 'client_errors', n_err, 'usage_days', n_use, 'messages_seen', n_seen));
  return jsonb_build_object('email_bodies', n_mail, 'codes', n_codes, 'previews', n_prev, 'client_errors', n_err, 'usage_days', n_use);
end $$;

insert into app.door_route (route, fn, roles, refusal) values ('staff_read:stuck_settings', 'app.stuck_settings', null, null);
revoke all on function app.stuck_settings(jsonb), app.trim_storage() from public, anon, authenticated;
grant execute on function app.trim_storage() to service_role;
update app.schema_marker set version = 47, applied_at = now();

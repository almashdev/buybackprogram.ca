-- 0195_marketing_gap: nobody gets two marketing emails within two days (platform REQ-150). See docs/changes. Tests: db/tests/99_zzzzzzz_marketing_gap.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp) values
  ('marketing_gap_days', '2', 'Days between two marketing emails to the same person (0: no wait)', 'email');

-- Asked each time the post goes out. A second marketing email waits until the gap is over; a holiday greeting has its own day, so it goes
-- first, and when the person had another one in the last days it does not go. A message to our own staff (a test) never waits.
create function app.marketing_gap(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_gap interval := make_interval(days => least(greatest(app.setting_num('marketing_gap_days', 2)::integer, 0), 30)); n integer;
begin
  if v_gap = interval '0' then return 0; end if;
  with due as (
    select o.id, o.code is not distinct from 'holiday_greeting' or o.template is not distinct from 'holiday_greeting' as greeting, lower(btrim(o.to_address)) as who,
      row_number() over (partition by lower(btrim(o.to_address)) order by (o.code is not distinct from 'holiday_greeting' or o.template is not distinct from 'holiday_greeting') desc, o.send_after, o.created_at, o.id) as rn
    from app.notification_outbox o where o.status = 'queued' and o.category = 'marketing' and o.send_after <= p_now and coalesce(o.claimed_at < p_now - interval '5 minutes', true)
      and not exists (select 1 from app.staff t where t.email = lower(btrim(o.to_address)))),
  held as (
    select d.id, d.greeting, coalesce((select max(coalesce(x.sent_at, x.claimed_at)) from app.notification_outbox x where lower(btrim(x.to_address)) = d.who and x.id <> d.id and x.category = 'marketing'
        and (x.sent_at > p_now - v_gap or (x.status = 'queued' and x.claimed_at > p_now - interval '5 minutes'))), case when d.rn > 1 then p_now end) + v_gap as until
    from due d)
  update app.notification_outbox o set send_after = case when h.greeting then o.send_after else h.until end, status = case when h.greeting then 'suppressed' else o.status end,
      last_error = case when h.greeting then 'had another marketing email in the last days' else o.last_error end
    from held h where h.id = o.id and h.until > p_now;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function app.marketing_gap(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$begin
  with take as$o$, $n$begin
  perform app.marketing_gap();
  with take as$n$);

update app.schema_marker set version = 195, applied_at = now();

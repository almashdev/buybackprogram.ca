-- 0194_sign_again_reminders: a bill of sale to sign again is chased by itself (platform REQ-150). See docs/changes. Tests: db/tests/99_zzzzzzz_loose_ends.sql.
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
  ('sign_again_remind_days', '3', 'A bill of sale to sign again: first reminder to the seller after this many days', 'sales'),
  ('sign_again_remind_again_days', '7', 'A bill of sale to sign again: second and last reminder after this many days. Three days later Sales gets a To do', 'sales');

-- The payout waits for this signature, and staff had to remember to send the link again. Two reminders by day, then a person calls.
create function app.sign_again_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.agreement_replaced; s app.sale; v_to text; v_step integer; v_age interval; n integer := 0;
  v_first interval := make_interval(days => greatest(app.setting_num('sign_again_remind_days', 3)::integer, 1)); v_again interval;
begin
  v_again := greatest(make_interval(days => app.setting_num('sign_again_remind_again_days', 7)::integer), v_first + interval '2 days');
  update app.todo t set done_at = p_now where t.source like 'sale_sign_again:%' and t.done_at is null
    and not exists (select 1 from app.sale x where 'sale_sign_again:' || x.id = t.source and (app.sign_again_open(x)).id is not null);
  if extract(hour from p_now at time zone 'America/Toronto') not between 9 and 19 then return 0; end if;
  for r in select * from app.agreement_replaced where signed_again_at is null and replaced_at <= p_now - v_first and replaced_at > p_now - interval '60 days' order by replaced_at loop
    select * into s from app.sale where id = r.sale_id;
    continue when (app.sign_again_open(s)).id is null;
    v_to := app.sale_email(s); v_age := p_now - r.replaced_at; v_step := case when v_age >= v_again then 2 else 1 end;
    if app.email_may_send(v_to, 'transactional') and not app.person_only(v_to)
      and not exists (select 1 from app.notification_outbox where code = 'bill_of_sale_ready' and vars ->> 'sale_id' = s.id::text and created_at > p_now - interval '47 hours')
      and app.notify('bill_of_sale_ready', v_to, app.sale_vars(s) || jsonb_build_object('reason', r.reason), 'sign-again:' || r.id || ':reminder:' || v_step) is not null then n := n + 1; end if;
    if v_age >= v_again + interval '3 days' and not exists (select 1 from app.todo where source = 'sale_sign_again:' || s.id and (done_at is null or created_at > r.replaced_at)) then
      insert into app.todo (title, due, priority, source, kind, role, url, assignee, detail) values ('Call the seller of ' || s.code || ': the bill of sale is not signed', (p_now at time zone 'America/Toronto')::date, 2, 'sale_sign_again:' || s.id, 'sale', 'sales', '/staff/sales/' || s.id,
        (select id from app.staff where id = s.owner_id and active and suspended_at is null), 'Asked ' || to_char(r.replaced_at at time zone 'America/Toronto', 'FMMonth FMDD') || '. Reminders by email did not help. Nothing is paid before they sign.');
      perform app.live_bump(array['todos']);
    end if;
  end loop;
  return n;
end $$;
revoke all on function app.sign_again_tick(timestamptz) from public, anon, authenticated;
select pg_temp.patch_fn('app.intake_followups(timestamptz)'::regprocedure, $o$  perform pg_advisory_xact_lock(hashtext('intake_followups'));$o$, $n$  perform pg_advisory_xact_lock(hashtext('intake_followups'));
  perform app.sign_again_tick(p_now);$n$);

update app.schema_marker set version = 194, applied_at = now();

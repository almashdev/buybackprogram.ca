-- 0117: what a staff member can pick for the widget (REQ-120, kit 0.71.0), and how many things are late.
-- app.glance_staff of 0112 with three additions: `late` (a lead past its first reply target, a chat past chat_late_minutes, a device past
-- the day it must go back: the rules of the pages), `groups` (count, late and the first three of each kind of work the role has), and
-- four drop-offs in `next`. Same sign-in checks, same rule: no name, amount or code.
-- what waits for a role, the longest wait first, and the next drop-offs. The same lists as the portal's pages show that role
create or replace function app.glance_staff(p_staff uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with me as (select id, case when owner then 'admin' else role end role from app.staff where id = p_staff),
  w as (
    select 'lead' what, l.id, l.created_at since, l.status = 'new' and l.first_reply_at is null and coalesce(l.first_reply_due_at < now(), false) late, (select m.id from app.device_model m where m.slug = l.device ->> 'model') model, case when l.device ->> 'quantity' ~ '^\d{1,4}$' then (l.device ->> 'quantity')::integer else 1 end n
      from app.lead l, me where me.role in ('sales', 'admin') and l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')
    union all select 'chat', c.id, coalesce(c.waiting_since, c.last_at), coalesce(c.waiting_since < now() - make_interval(mins => app.setting_num('chat_late_minutes', 10)::integer), false), null, 1 from app.chat c, me where me.role in ('sales', 'admin') and c.status = 'waiting' and (me.role = 'admin' or c.owner_id is null or c.owner_id = me.id)
    union all select 'price', s.id, s.created_at, false, null, s.quantity from app.sale s, me where me.role in ('sales', 'admin') and s.status = 'requested' and (me.role = 'admin' or s.owner_id is null or s.owner_id = me.id)
    union all select case s.status when 'received' then 'check' when 'return_due' then 'return' else 'arrange' end, s.id, s.updated_at, s.status = 'return_due' and coalesce(s.return_due_by < app.today_toronto(), false), null, s.quantity from app.sale s, me
      where me.role in ('intake', 'admin') and (s.status in ('received', 'return_due') or (s.status = 'accepted' and exists (select 1 from app.agreement a where a.sale_id = s.id)))
    -- Finance has done its part of a payout that waits for an Admin
    union all select case when y.status = 'ready' and y.needs_approval then 'approve' else 'payout' end, y.sale_id, y.created_at, false, null, s.quantity from app.payout y join app.sale s on s.id = y.sale_id, me
      where me.role in ('finance', 'admin') and y.status in ('due', 'ready', 'approved', 'failed') and (me.role = 'admin' or not (y.status = 'ready' and y.needs_approval))
    union all select 'id', i.id, i.created_at, false, null, 1 from app.identity_check i, me where me.role in ('finance', 'admin') and i.status = 'pending'),
  -- the groups are the boards a person can pick for the widget
  g as (select w.*, case when what in ('lead', 'chat') then 'reply' when what = 'price' then 'offer' when what in ('payout', 'approve') then 'payout' when what = 'id' then 'id' else 'device' end grp from w),
  o as (select g.*, row_number() over (order by since, id) ra, row_number() over (partition by grp order by since, id) rg from g),
  r as (select o.*, jsonb_build_object('what', what, 'id', id, 'since', since)
      || case when what in ('chat', 'id') then '{"n": 1, "item": null, "photo": null}' when what = 'lead' then app.glance_thing(model, n) else app.glance_sale_thing(id, n) end j from o where ra <= 3 or rg <= 3)
  select jsonb_build_object('kind', 'staff', 'role', (select role from me), 'waiting', (select count(*) from w), 'late', (select count(*) from w where late),
    'first', (select coalesce(jsonb_agg(j order by ra), '[]'::jsonb) from r where ra <= 3),
    'groups', (select coalesce(jsonb_object_agg(x.grp, jsonb_build_object('n', x.n, 'late', x.late, 'first', (select jsonb_agg(j order by rg) from r where r.grp = x.grp and rg <= 3))), '{}'::jsonb)
      from (select grp, count(*) n, count(*) filter (where late) late from g group by grp) x),
    'next', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'at', s.dropoff_at) || app.glance_sale_thing(s.id, s.quantity) order by s.dropoff_at, s.id), '[]'::jsonb)
      from (select * from app.sale where status = 'dropoff_booked' and dropoff_at >= now() order by dropoff_at, id limit 4) s)) $$;

update app.schema_marker set version = 117, applied_at = now();

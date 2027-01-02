-- 0173_alert_rows: every alert, To do and notice opens the exact row it is about (platform REQ-156). See docs/changes.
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

select pg_temp.patch_fn('app.identity_submit(app.sale,uuid)'::regprocedure, $o$'/staff/identity'$o$, $n$'/staff/identity?on=' || v_id$n$);
select pg_temp.patch_fn('app.identity_review(jsonb)'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || y.id$n$);
select pg_temp.patch_fn('app.payout_due(app.sale)'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || v_id$n$);
select pg_temp.patch_fn('app.payout_prepare(jsonb)'::regprocedure, $o$'/staff/payouts?view=approve'$o$, $n$'/staff/payouts?view=approve&on=' || y.id$n$);
select pg_temp.patch_fn('app.payout_day_reconcile(jsonb)'::regprocedure, $o$'/staff/payouts?view=days'$o$, $n$'/staff/payouts?view=days&on=' || v_day$n$);
select pg_temp.patch_fn('app.sales_tick()'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || y.id$n$);
select pg_temp.patch_fn('app.push_on_notice()'::regprocedure, $o$'/account'$o$, $n$'/account/updates?on=' || new.id$n$);
select pg_temp.patch_fn('app.review_submit(text,jsonb)'::regprocedure, $o$'/staff/reviews'$o$, $n$'/staff/reviews?on=' || v_id$n$);
select pg_temp.patch_fn('app.imei_auto_result(jsonb)'::regprocedure, $o$'/staff/risk'$o$, $n$'/staff/risk?on=' || d.id$n$);
select pg_temp.patch_fn('app.outside_reviews_sync(jsonb)'::regprocedure, $o$'/staff/reviews'$o$, $n$'/staff/reviews?on=' || v_id$n$);
select pg_temp.patch_fn('app.staff_inactivity_run()'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.staff_restore_request(uuid)'::regprocedure, $o$'/admin/staff-access'$o$, $n$'/admin/staff-access?on=' || s.id$n$);
select pg_temp.patch_fn('app.seller_bank_save(uuid,jsonb)'::regprocedure, $o$'/staff/payouts?view=banks'$o$, $n$'/staff/payouts?view=banks&on=' || v_id$n$);
select pg_temp.patch_fn('app.payout_awx_result(uuid,jsonb)'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || r.id$n$);
select pg_temp.patch_fn('app.payout_awx_watch()'::regprocedure, $o$'/staff/payouts'$o$, $n$'/staff/payouts?on=' || split_part(k.source, ':', 2)$n$);

-- what is still open from before: the same rule, where the To do says which row it was made for
update app.todo t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.source, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('payout_bank', '/staff/payouts?view=banks')) v(made_for, page)
 where t.done_at is null and t.url = v.page and split_part(t.source, ':', 1) = v.made_for and split_part(t.source, ':', 2) not in ('', 'unproven');
update app.alert t set url = split_part(t.url, '#', 1) || case when t.url like '%?%' then '&' else '?' end || 'on=' || split_part(t.grp, ':', 2) || coalesce('#' || nullif(split_part(t.url, '#', 2), ''), '')
  from (values ('payout_bank', '/staff/payouts?view=banks')) v(made_for, page)
 where t.read_at is null and t.url = v.page and split_part(t.grp, ':', 1) = v.made_for and split_part(t.grp, ':', 2) not in ('', 'unproven');

update app.schema_marker set version = 173, applied_at = now();

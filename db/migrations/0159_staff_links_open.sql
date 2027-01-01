-- 0159 Every link a staff list shows opens (almash REQ-149). A lead another rep holds is private to that rep and Admin, but To dos,
-- Unanswered, Business, Quotes and Activity still linked to it, and the link answered "not found". A rep's To dos and Unanswered now
-- leave those leads out; the lists for the whole team keep the row without the link. Intake may read the device list of a bulk sale:
-- their page of such a sale broke, because the page shows it to them and the door refused it. A shop device without a price is refused
-- in plain words. Backward compatible: same names, one new field (lead_open). Test: db/tests/99_zz_staff_links_open.sql.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- May the person signed in open this address? Only a lead is ever private; every other address says yes.
create function app.link_opens(p_url text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select app.lead_visible(l.owner_id, l.status) from app.lead l
    where l.id = (substring(p_url from '^/staff/leads/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))::uuid), true) $$;
revoke all on function app.link_opens(text) from public;

select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $$or assignee = app.staff_now()) order by created_at desc limit 300$$,
  $$or assignee = app.staff_now()) and app.link_opens(coalesce(url, case when source like 'lead_unanswered:%' then '/staff/leads/' || split_part(source, ':', 2) end)) order by created_at desc limit 300$$);
select pg_temp.patch_fn('app.unanswered_list(jsonb)'::regprocedure, $$and l.source <> 'unfinished_form'$$, $$and l.source <> 'unfinished_form' and app.lead_visible(l.owner_id, l.status)$$);
select pg_temp.patch_fn('app.business_list(jsonb)'::regprocedure, $$jsonb_build_object('lead_id', l.id,$$, $$jsonb_build_object('lead_id', l.id, 'lead_open', app.lead_visible(l.owner_id, l.status),$$);
select pg_temp.patch_fn('app.quotes_list(jsonb)'::regprocedure, $$'kept_email', q.contact_email is not null) order by$$,
  $$'kept_email', q.contact_email is not null, 'lead_open', app.link_opens('/staff/leads/' || coalesce((select l.id from app.lead l where l.quote_id = q.id limit 1), (select i.lead_id from app.lead_item i where i.quote_id = q.id limit 1)))) order by$$);
select pg_temp.patch_fn('app.activity_list(jsonb)'::regprocedure, $$'url', app.bug_link(app.sign_desk_url(url))$$, $$'url', case when app.link_opens(url) then app.bug_link(app.sign_desk_url(url)) end$$);

select pg_temp.patch_fn(oid::regprocedure, $$if (p_name like 'bulk%' or p_name = 'business_list') and v_role not in ('admin', 'sales') then$$,
  $$if (p_name like 'bulk%' or p_name = 'business_list') and v_role not in ('admin', 'sales') and not (p_name = 'bulk_get' and v_role = 'intake') then$$)
  from pg_proc where pronamespace = 'app'::regnamespace and proname = 'door';
select pg_temp.patch_fn('app.resale_save(jsonb)'::regprocedure, $$    insert into app.resale_item ($$,
  $$    if nullif(p ->> 'price_cents', '') is null then raise exception 'Type the price.' using errcode = 'P0001'; end if;
    insert into app.resale_item ($$);

update app.schema_marker set version = 159, applied_at = now();

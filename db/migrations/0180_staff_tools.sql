-- 0180 The database part of the staff tools (almash REQ-046, REQ-141). See docs/changes/0180_staff_tools.md.
-- The hub reads what a person wrote and how hot a lead is; the lead list is hottest first where it is cut; the To do of a waiting
-- chat says their last three messages; an agent's To do opens its record; money keeps its cents. Test: db/tests/99_zz_staff_tools.sql.
-- 0172 to 0180 belong to the release that is being finished; every change below is a patch, so either order works.
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $patch$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $patch$;

-- Money keeps its cents when there are any: 28499 is $284.99, 28500 is $285. app.money_exact was that rule beside this one.
create or replace function app.money(p_cents integer) returns text language sql immutable set search_path = app as $$
  select '$' || to_char(p_cents / 100.0, case when p_cents % 100 = 0 then 'FM999,999,990' else 'FM999,999,990.00' end) $$;
create or replace function app.money_exact(p_cents integer) returns text language sql immutable set search_path = app, pg_temp as $$ select app.money(p_cents) $$;

-- 1. In their own words, on one line and at most 500 characters; without any, what they asked for.
create function app._lead_words(l app.lead) returns text language sql stable set search_path = app, pg_temp as $$
  select coalesce(nullif(left(btrim(regexp_replace(l.message, '\s+', ' ', 'g')), 500), ''),
    (select case when l.kind = 'buy' then 'Wants to buy: ' when l.kind = 'ask_us' then 'Asks for a price: ' else 'Wants to sell: ' end || left(w, 480)
       from (select nullif(concat_ws(', ', nullif(l.device ->> 'model_name', ''), nullif(l.device ->> 'storage', ''), nullif(l.device ->> 'condition_label', ''),
         nullif(l.device ->> 'device_count', '') || ' devices', case when l.device ->> 'model_name' is null then nullif(l.device ->> 'device_types', '') end), '') as w) x where w is not null)) $$;
revoke all on function app._lead_words(app.lead) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app.internal_list(text,integer,timestamptz,text,jsonb)'::regprocedure, $o$'url', '/staff/leads/' || l.id)
      from app.lead l where p_what = 'leads'$o$, $n$'url', '/staff/leads/' || l.id, 'message', app._lead_words(l),
        'heat', case when l.status in ('won', 'lost') then 0 else l.intent_score end)
      from app.lead l where p_what = 'leads'$n$);
select pg_temp.patch_fn('app.internal_orders(integer,timestamptz,text,jsonb)'::regprocedure, $o$'url', '/staff/sales/' || s.id) row$o$,
  $n$'url', '/staff/sales/' || s.id, 'message', coalesce((select app._lead_words(l) from app.lead l where l.id = s.lead_id), 'Wants to sell: ' || left(s.title, 480))) row$n$);

-- 2. The list stops at 200 rows: of the open leads the hottest are in it, however old. Closed ones stay newest first.
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, 'jsonb_agg(app.lead_row(l) order by l.created_at desc)', $n$jsonb_agg(app.lead_row(l) order by case when p ->> 'scope' = 'closed' then 0 else l.intent_score end desc, l.created_at desc)$n$);
select pg_temp.patch_fn('app.leads_list(jsonb)'::regprocedure, 'order by l.created_at desc limit 200', $n$order by case when p ->> 'scope' = 'closed' then 0 else l.intent_score end desc, l.created_at desc limit 200$n$);

-- 4. "hello?" after a question no longer hides the question: the last three messages of one day, oldest first (kit reply-words-all).
select pg_temp.patch_fn('app.reply_todo_words()'::regprocedure, 'when length(m.body) > 300 then left(m.body, 297)', 'when length(m.body) > 400 then left(m.body, 397)');
select pg_temp.patch_fn('app.reply_todo_words()'::regprocedure, $o$(select btrim(regexp_replace(x.body, '\s+', ' ', 'g')) as body from app.chat_message x
                          where x.chat_id = c.ref and x.sender = 'visitor' order by x.id desc limit 1) m on true$o$,
  $n$(select string_agg(y.body, ' / ' order by y.id) as body
                           from (select x.id, x.at, max(x.at) over () as last, btrim(regexp_replace(x.body, '\s+', ' ', 'g')) as body from app.chat_message x
                                  where x.chat_id = c.ref and x.sender = 'visitor' order by x.id desc limit 3) y
                          where y.body <> '' and y.at > y.last - interval '1 day') m on true$n$);

-- 5. An agent's To do about a lead, a sale or a chat opens that record; it had no address.
create function app._agent_url(p_kind text, p_ref text) returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when id is null then null when p_kind = 'chat' or p_ref like 'chat:%' then '/staff/inbox?c=chat:' || id
    when p_kind = 'sale_message' or p_ref like 'sale:%' then '/staff/sales/' || id when p_kind like 'lead\_%' or p_ref like 'lead:%' then '/staff/leads/' || id end
  from (select substring(split_part(p_ref, '@', 1) from '^(?:[a-z_]+:)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$') as id) x $$;
revoke all on function app._agent_url(text, text) from public, anon, authenticated, service_role;
select pg_temp.patch_fn('app._agent_handback(app.agent_item)'::regprocedure, 'insert into app.todo (detail, title, priority, source) values (', 'insert into app.todo (url, detail, title, priority, source) values (app._agent_url(p_item.kind, p_item.source_ref), ');
update app.todo t set url = app._agent_url(i.kind, i.source_ref)
  from (select distinct on (role, split_part(source_ref, '@', 1)) role, kind, source_ref from app.agent_item where source_ref is not null order by role, split_part(source_ref, '@', 1), created_at desc) i
 where t.done_at is null and t.url is null and t.source = left('agent_handback:' || i.role || ':' || split_part(i.source_ref, '@', 1), 200) and app._agent_url(i.kind, i.source_ref) is not null;

update app.schema_marker set version = 180, applied_at = now();

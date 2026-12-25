-- 0107: the staff desk. One search over leads, sales, sellers, disputes and models, each only for the roles that may open it; a
-- To do says who or what it is about and links to the record; and "quote to request" counts people, so it can never pass 100%.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- the record behind a To do: its source names it ("lead_unanswered:<lead>", "sale_route:<sale>")
create function app.todo_about(p_source text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when split_part(p_source, ':', 1) in ('lead_unanswered', 'sitecall') and split_part(p_source, ':', 2) ~ '^[0-9a-f-]{36}$' then
      (select concat_ws(', ', coalesce(nullif(l.name, ''), 'No name given'), coalesce(nullif(l.company, ''), l.device ->> 'model_name')) from app.lead l where l.id = split_part(p_source, ':', 2)::uuid)
    when split_part(p_source, ':', 1) in ('sale_route', 'sale_inspect', 'sale_return', 'sale_message', 'sale_evidence', 'sale_chat') and split_part(p_source, ':', 2) ~ '^[0-9a-f-]{36}$' then
      (select concat_ws(', ', s.contact ->> 'name', s.title) from app.sale s where s.id = split_part(p_source, ':', 2)::uuid) end $$;
revoke all on function app.todo_about(text) from public, anon, authenticated, service_role;

select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$'id', id, 'title', title,$o$, $n$'id', id, 'title', title, 'about', app.todo_about(source),$n$);
select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$when source = 'price_review' then '/staff/prices' end)$o$, $n$when source = 'price_review' then '/staff/prices'
      when source like 'reply_unanswered:%' then '/staff/unanswered' when source like 'bug:%' then '/staff/bug-reports/' || split_part(source, ':', 2)
      when source like 'crash:%' then '/admin/health' when source like 'social_plan:%' then '/admin/growth' end)$n$);

-- people with a quote in the last 7 days, and how many of them sent a request
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$    'todos_open',$o$, $n$    'quote_people_7d', (select count(distinct coalesce(visitor, id::text)) from app.quote where created_at > now() - interval '7 days'),
    'quote_requests_7d', (select count(distinct coalesce(q.visitor, q.id::text)) from app.quote q where q.created_at > now() - interval '7 days'
      and exists (select 1 from app.lead l where l.created_at >= q.created_at and (l.quote_id = q.id or l.visitor = q.visitor))),
    'todos_open',$n$);

create function app.desk_search(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_q text := left(trim(coalesce(p ->> 'q', '')), 60); v_like text; v_digits text; v_role text := app.role_now(); v_out jsonb := '[]'::jsonb; v_sales boolean; v_money boolean;
begin
  if length(v_q) < 2 then return v_out; end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  v_digits := regexp_replace(v_q, '\D', '', 'g');
  v_digits := case when v_q ~ '^[0-9 ()+.-]+$' and length(v_digits) >= 4 then v_digits end;
  v_sales := v_role in ('admin', 'sales'); v_money := v_role in ('admin', 'finance');
  v_out := v_out || coalesce((select jsonb_agg(jsonb_build_object('kind', 'sale', 'title', s.code || ', ' || s.title, 'detail', s.contact ->> 'name', 'status', s.status, 'url', '/staff/sales/' || s.id) order by s.updated_at desc)
    from (select * from app.sale x where x.code ilike v_like or x.title ilike v_like or x.contact ->> 'name' ilike v_like or x.contact ->> 'email' ilike v_like or x.label_tracking ilike v_like
      or (v_digits is not null and regexp_replace(coalesce(x.contact ->> 'phone', ''), '\D', '', 'g') like '%' || v_digits)
      or exists (select 1 from app.sale_device d where d.sale_id = x.id and (d.imei = v_digits or upper(d.serial) = upper(v_q))) order by x.updated_at desc limit 8) s), '[]'::jsonb);
  if v_sales then
    v_out := v_out || coalesce((select jsonb_agg(jsonb_build_object('kind', 'lead', 'title', coalesce(nullif(l.name, ''), 'No name given'), 'detail', concat_ws(', ', nullif(l.company, ''), l.device ->> 'model_name'), 'status', l.status, 'url', '/staff/leads/' || l.id) order by l.created_at desc)
      from (select * from app.lead x where app.lead_visible(x.owner_id, x.status) and (x.name ilike v_like or x.company ilike v_like or x.device ->> 'model_name' ilike v_like
        -- a contact detail finds the lead only for the person who may see it
        or ((v_role = 'admin' or x.owner_id = app.staff_now()) and (x.email ilike v_like or (v_digits is not null and regexp_replace(coalesce(x.phone, ''), '\D', '', 'g') like '%' || v_digits)))) order by x.created_at desc limit 8) l), '[]'::jsonb)
      || coalesce((select jsonb_agg(jsonb_build_object('kind', 'model', 'title', m.name, 'detail', 'Price table', 'url', '/staff/prices?type=' || m.type_id || '&model=' || m.slug) order by m.name)
      from (select * from app.device_model x where x.active and x.name ilike v_like order by x.name limit 5) m), '[]'::jsonb);
  end if;
  if v_role = 'admin' then
    v_out := v_out || coalesce((select jsonb_agg(jsonb_build_object('kind', 'seller', 'title', coalesce(nullif(s.name, ''), s.email), 'detail', s.email, 'url', '/admin/sellers/' || s.id) order by s.created_at desc)
      from (select * from app.seller x where x.deleted_at is null and (x.name ilike v_like or x.email ilike v_like or (v_digits is not null and regexp_replace(coalesce(x.phone, ''), '\D', '', 'g') like '%' || v_digits)) order by x.created_at desc limit 5) s), '[]'::jsonb);
  end if;
  if v_money then
    v_out := v_out || coalesce((select jsonb_agg(jsonb_build_object('kind', 'dispute', 'title', d.number, 'detail', d.reason, 'status', d.status, 'url', '/staff/disputes/' || d.id) order by d.opened_at desc)
      from (select * from app.dispute x where x.number ilike v_like or x.provider_ref ilike v_like order by x.opened_at desc limit 5) d), '[]'::jsonb);
  end if;
  return v_out;
end $$;
revoke all on function app.desk_search(jsonb) from public, anon, authenticated, service_role;
insert into app.door_route (route, fn, roles, refusal) values ('staff_read:desk_search', 'app.desk_search', null, null);

-- Admin: raise or lower many prices at once, for one device type or one model. Whole dollars to the nearest 5, each through price_set
-- (its limits, its audit trail and the price alerts all apply). A paused price stays paused, a price too old to show stays "ask us"
-- until a person confirms it, and a price that follows the market still follows it.
create function app.prices_shift(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_pct numeric := (p ->> 'percent')::numeric; r record; n integer := 0; v_new integer;
begin
  if v_pct is null or v_pct = 0 or abs(v_pct) > 30 then raise exception 'Type a percent from -30 to 30, not zero.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'type', '') is null then raise exception 'Choose the device type.' using errcode = 'P0001'; end if;
  for r in select m.slug, d.storage, d.condition, d.price_cents, d.active, d.market_pinned, d.id from app.device_price d join app.device_model m on m.id = d.model_id
    where m.type_id = p ->> 'type' and (nullif(p ->> 'model', '') is null or m.slug = p ->> 'model')
      and d.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer loop
    v_new := (round(r.price_cents * (1 + v_pct / 100) / 500) * 500)::integer;
    -- rounding never turns a cut into a raise, nor a raise into a cut
    v_new := case when v_pct < 0 then least(greatest(v_new, 500), r.price_cents) else greatest(v_new, r.price_cents) end;
    if v_new = r.price_cents then continue; end if;
    perform app.price_set(jsonb_build_object('model', r.slug, 'storage', r.storage, 'condition', r.condition, 'price_cents', v_new, 'active', r.active));
    update app.device_price set market_pinned = r.market_pinned where id = r.id;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'No current price changes at that percent. A price that needs a review is not changed here.' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
revoke all on function app.prices_shift(jsonb) from public, anon, authenticated, service_role;
insert into app.door_route (route, fn, roles, refusal) values ('admin_do:prices_shift', 'app.prices_shift', array[]::text[], 'Changing many prices at once is for administrators.');

update app.schema_marker set version = 107, applied_at = now();

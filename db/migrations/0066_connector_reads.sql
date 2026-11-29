-- 0066: connector read tools (from CarmaCars r50 3870 and 3871: evidence reads for the Admin connector). Through the door,
-- as the person whose key it is, by role:
--   staff_read:cx_comms       a sale's or a lead's conversation: calls on the shared line (times, answered, missed, who),
--                             texts, notes, messages on the sale, website chats, emails received and emails sent (subject,
--                             template and status: never an address). Sales: only leads and sales they hold. No call
--                             recordings exist here: calls run through Quo in the hub, with no recording notice.
--   staff_read:cx_id_checks   ID checks with who decided and when, and the ID images as file references (Finance and Admin)
--   staff_read:cx_tax         expenses with their GST/HST (input tax credits) and shop sales with the GST/HST inside the
--                             price (ledger_hst_bps), for a date range, with totals (Finance and Admin)
--   staff_read:cx_photos      a sale's device, intake and test photos as file references (every role but a seller)
-- A file reference is {"_file": "<document id>"}: the connector turns it into a signed link for ten minutes, bound to the
-- person, and the file route asks app.document_open again (ID images: Finance and Admin, each opening audited).
-- Payer matching (CarmaCars 3871) is n/a: no customer pays BuyBack by card; sellers are paid out by e-Transfer.

create function app._cx_digits(p text) returns text language sql immutable set search_path = pg_catalog as $$
  select right(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), 10) $$;

create function app.cx_comms(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_catalog, pg_temp as $$
declare v_sale app.sale; v_lead app.lead; v_seller app.seller; v_phones text[]; v_emails text[]; v_role text := app.role_now(); v_me uuid := app.staff_now();
begin
  if p ? 'sale_id' then
    select * into v_sale from app.sale where id = (p ->> 'sale_id')::uuid;
    if v_sale.id is null then raise exception 'No such sale.' using errcode = 'P0002'; end if;
    select * into v_lead from app.lead where id = v_sale.lead_id;
    select * into v_seller from app.seller where id = v_sale.seller_id;
  elsif p ? 'lead_id' then
    select * into v_lead from app.lead where id = (p ->> 'lead_id')::uuid;
    if v_lead.id is null then raise exception 'No such lead.' using errcode = 'P0002'; end if;
    select * into v_sale from app.sale where lead_id = v_lead.id;
    select * into v_seller from app.seller where id = v_sale.seller_id;
  else
    raise exception 'Give a sale_id or a lead_id.' using errcode = '22023';
  end if;
  if v_role = 'sales' and coalesce(v_sale.owner_id, v_lead.owner_id) is distinct from v_me then
    raise exception 'Only the person who holds this lead or sale reads its conversation.' using errcode = '42501';
  end if;
  if v_role = 'intake' then raise exception 'Intake does not read seller conversations.' using errcode = '42501'; end if;
  v_phones := array_remove(array[app._cx_digits(v_lead.phone), app._cx_digits(v_seller.phone), app._cx_digits(v_sale.contact ->> 'phone')], '');
  v_emails := array_remove(array[lower(v_lead.email), lower(v_seller.email), lower(v_sale.contact ->> 'email')], null);
  return jsonb_build_object(
    'sale', case when v_sale.id is not null then jsonb_build_object('id', v_sale.id, 'code', v_sale.code, 'status', v_sale.status) end,
    'lead', case when v_lead.id is not null then jsonb_build_object('id', v_lead.id, 'status', v_lead.status, 'created_at', v_lead.created_at) end,
    'calls', coalesce((select jsonb_agg(jsonb_build_object('direction', c.direction, 'started_at', c.started_at, 'answered', c.answered_at is not null, 'missed', c.missed,
        'seconds', case when c.answered_at is not null and c.ended_at is not null then extract(epoch from c.ended_at - c.answered_at)::int end,
        'answered_by', (select s.name from app.staff s where s.id = c.answered_by)) order by c.started_at desc)
      from app.phone_call c join app.phone_thread t on t.id = c.thread_id where app._cx_digits(t.phone) = any (v_phones)), '[]'),
    'recordings', 'none: calls run through the shared line in the Almash hub and are not recorded',
    'texts', coalesce((select jsonb_agg(jsonb_build_object('direction', m.direction, 'at', m.at, 'body', m.body, 'kind', m.kind, 'sent_by', (select s.name from app.staff s where s.id = m.sent_by)) order by m.at desc)
      from app.phone_message m join app.phone_thread t on t.id = m.thread_id where app._cx_digits(t.phone) = any (v_phones)), '[]'),
    'notes', coalesce((select jsonb_agg(x order by x ->> 'at' desc) from (
        select jsonb_build_object('on', 'lead', 'kind', n.kind, 'at', n.at, 'body', n.body, 'by', (select s.name from app.staff s where s.id = n.author)) x from app.lead_note n where n.lead_id = v_lead.id
        union all
        select jsonb_build_object('on', 'sale', 'kind', 'note', 'at', n.at, 'body', n.body, 'by', (select s.name from app.staff s where s.id = n.author)) from app.sale_note n where n.sale_id = v_sale.id) q), '[]'),
    'sale_messages', coalesce((select jsonb_agg(jsonb_build_object('sender', m.sender, 'at', m.at, 'body', m.body, 'read_at', m.read_at) order by m.at desc) from app.sale_message m where m.sale_id = v_sale.id), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('channel', ch.channel, 'status', ch.status, 'messages',
        (select jsonb_agg(jsonb_build_object('sender', cm.sender, 'at', cm.at, 'body', cm.body) order by cm.at) from app.chat_message cm where cm.chat_id = ch.id)) order by ch.created_at desc)
      from app.chat ch where ch.lead_id = v_lead.id), '[]'),
    'emails_in', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'subject', e.subject, 'body', left(e.body, 2000)) order by e.created_at desc)
      from app.inbound_email e where e.sale_id = v_sale.id or e.lead_id = v_lead.id), '[]'),
    'emails_out', coalesce((select jsonb_agg(jsonb_build_object('at', o.created_at, 'subject', o.subject, 'template', o.template, 'status', o.status, 'sent_at', o.sent_at) order by o.created_at desc)
      from (select * from app.notification_outbox where lower(to_address) = any (v_emails) and category <> 'marketing' order by created_at desc limit 50) o), '[]'));
end $$;

create function app.cx_id_checks(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_catalog, pg_temp as $$
begin
  if app.role_now() not in ('admin', 'finance') then raise exception 'ID checks are for Finance and Admin.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'status', i.status, 'reason', i.reason, 'created_at', i.created_at, 'reviewed_at', i.reviewed_at,
      'reviewed_by', (select s.name from app.staff s where s.id = i.reviewed_by), 'seller', se.name, 'sale', (select sa.code from app.sale sa where sa.id = i.sale_id),
      'images', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'file', jsonb_build_object('_file', d.id)) order by d.kind)
        from app.document d where d.kind in ('id_front', 'id_back') and d.purged_at is null and (d.id = i.doc_id or (d.sale_id = i.sale_id and d.seller_id = i.seller_id))), '[]'))
      order by i.created_at desc)
    from (select * from app.identity_check x
           where (not p ? 'status' or x.status = p ->> 'status') and (not p ? 'sale_id' or x.sale_id = (p ->> 'sale_id')::uuid)
           order by x.created_at desc limit 100) i join app.seller se on se.id = i.seller_id), '[]');
end $$;

create function app.cx_tax(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_catalog, pg_temp as $$
declare v_from date := coalesce(nullif(p ->> 'from', '')::date, date_trunc('month', now() at time zone 'America/Toronto')::date);
  v_to date := coalesce(nullif(p ->> 'to', '')::date, (now() at time zone 'America/Toronto')::date); v_bps numeric := app.setting_num('ledger_hst_bps', 1300);
begin
  if app.role_now() not in ('admin', 'finance') then raise exception 'Tax records are for Finance and Admin.' using errcode = '42501'; end if;
  if v_to < v_from or v_to - v_from > 400 then raise exception 'Pick a range of at most 400 days, from before to.' using errcode = '22023'; end if;
  return jsonb_build_object('from', v_from, 'to', v_to, 'hst_rate_bps', v_bps,
    'expenses', coalesce((select jsonb_agg(jsonb_build_object('spent_on', e.spent_on, 'vendor', e.vendor, 'category', e.category, 'total_cents', e.amount_cents, 'hst_cents', e.tax_cents,
        'net_cents', e.amount_cents - e.tax_cents, 'note', e.note) order by e.spent_on desc) from app.expense e where e.spent_on between v_from and v_to), '[]'),
    'shop_sales', coalesce((select jsonb_agg(jsonb_build_object('number', r.number, 'title', r.title, 'sold_on', (r.sold_at at time zone 'America/Toronto')::date, 'total_cents', r.price_cents,
        'hst_cents', round(r.price_cents * v_bps / (10000 + v_bps))::int, 'net_cents', r.price_cents - round(r.price_cents * v_bps / (10000 + v_bps))::int) order by r.sold_at desc)
      from app.resale_item r where r.status = 'sold' and (r.sold_at at time zone 'America/Toronto')::date between v_from and v_to), '[]'),
    'totals', jsonb_build_object(
      'hst_paid_cents', (select coalesce(sum(tax_cents), 0) from app.expense where spent_on between v_from and v_to),
      'hst_collected_cents', (select coalesce(sum(round(price_cents * v_bps / (10000 + v_bps))), 0)::bigint from app.resale_item where status = 'sold' and (sold_at at time zone 'America/Toronto')::date between v_from and v_to)),
    'note', 'Sellers are individuals selling their own devices: purchases from them carry no GST/HST.');
end $$;

create function app.cx_photos(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_catalog, pg_temp as $$
declare v_sale app.sale; v_role text := app.role_now();
begin
  select * into v_sale from app.sale where id = (p ->> 'sale_id')::uuid;
  if v_sale.id is null then raise exception 'No such sale.' using errcode = 'P0002'; end if;
  if v_role = 'sales' and v_sale.owner_id is distinct from app.staff_now() then raise exception 'Only the person who holds this sale reads its photos.' using errcode = '42501'; end if;
  return jsonb_build_object('sale', v_sale.code, 'photos', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'device', (select sd.n || ': ' || sd.model_name from app.sale_device sd where sd.id = d.device_id),
      'at', d.created_at, 'file', jsonb_build_object('_file', d.id)) order by d.created_at)
    from app.document d where d.sale_id = v_sale.id and d.kind in ('device_photo', 'intake_photo', 'test_shot') and d.purged_at is null), '[]'));
end $$;

revoke all on function app._cx_digits(text), app.cx_comms(jsonb), app.cx_id_checks(jsonb), app.cx_tax(jsonb), app.cx_photos(jsonb) from public, anon, authenticated;
-- reached only through the door (app.door_route): no direct grant

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:cx_comms', 'app.cx_comms', array['sales', 'finance'], 'Conversations are for Sales on their own leads, Finance and Admin.'),
  ('staff_read:cx_id_checks', 'app.cx_id_checks', array['finance'], 'ID checks are for Finance and Admin.'),
  ('staff_read:cx_tax', 'app.cx_tax', array['finance'], 'Tax records are for Finance and Admin.'),
  ('staff_read:cx_photos', 'app.cx_photos', array['sales', 'intake', 'finance'], null);

update app.schema_marker set version = 66, applied_at = now();

-- BuyBack 0017: what people see and what runs by itself for release 2. The sale views for sellers and staff, the seller
-- portal reads, the sale timers (reminders, expiry, late payouts), staff digests, nightly data health, texts through the
-- hub gateway, the whole person on a lead, bulk assignment, auto leads, the Sales dashboard, and the hub's orders and money.
-- Ported from CarmaCars 0441_data_health, 0741_r33h_expired_offers_become_leads, 2411_r40_leads, the reminders engine,
-- the staff digests and the customer portal reads. Changed: the nouns, and money is payouts out.

insert into app.notification_type (code, audience, category, label) values
  ('offer_ready', 'seller', 'transactional', 'Offer ready'), ('offer_reminder', 'seller', 'transactional', 'Offer reminder'), ('offer_expired', 'seller', 'transactional', 'Offer expired'),
  ('offer_withdrawn', 'seller', 'transactional', 'Offer withdrawn'), ('bill_of_sale_ready', 'seller', 'transactional', 'Bill of sale ready to sign'), ('bill_of_sale_signed', 'seller', 'transactional', 'Bill of sale signed'),
  ('device_label_ready', 'seller', 'transactional', 'Prepaid label ready'), ('device_dropoff_booked', 'seller', 'transactional', 'Drop-off booked'), ('device_received', 'seller', 'transactional', 'Device received'),
  ('device_inspected_ok', 'seller', 'transactional', 'Inspection confirmed the offer'), ('final_offer_ready', 'seller', 'transactional', 'Final offer ready'), ('final_offer_reminder', 'seller', 'transactional', 'Final offer reminder'),
  ('device_return_started', 'seller', 'transactional', 'Return started'), ('device_returned', 'seller', 'transactional', 'Device sent back'),
  ('payout_sent', 'seller', 'transactional', 'Payout sent'), ('payout_failed', 'seller', 'transactional', 'Payout could not be sent'),
  ('seller_identity_needed', 'seller', 'transactional', 'ID needed'), ('seller_identity_approved', 'seller', 'transactional', 'ID approved'), ('seller_identity_rejected', 'seller', 'transactional', 'ID not accepted'),
  ('seller_staff_message', 'seller', 'transactional', 'Message from staff'), ('seller_account_created', 'seller', 'transactional', 'Account created'),
  ('account_password_reset', 'seller', 'transactional', 'Password reset'), ('account_security_notice', 'seller', 'transactional', 'Security notice'), ('account_deleted', 'seller', 'transactional', 'Account deleted'),
  ('staff_offer_accepted', 'staff', 'staff', 'Offer accepted'), ('staff_offer_declined', 'staff', 'staff', 'Offer declined'), ('staff_seller_message', 'staff', 'staff', 'Seller message'),
  ('staff_identity_review', 'staff', 'staff', 'ID to review'), ('staff_final_offer_declined', 'staff', 'staff', 'Final offer declined'), ('staff_payout_due', 'staff', 'staff', 'Payout due'),
  ('staff_approval_needed', 'staff', 'staff', 'Approval needed'), ('staff_risk_hold', 'staff', 'staff', 'Hold: needs a decision'), ('staff_payout_late', 'staff', 'staff', 'Payout late'),
  ('staff_digest_sales', 'staff', 'staff', 'Daily digest, Sales'), ('staff_digest_intake', 'staff', 'staff', 'Daily digest, Intake'), ('staff_digest_finance', 'staff', 'staff', 'Daily digest, Finance'), ('staff_digest_admin', 'staff', 'staff', 'Daily digest, Admin');

insert into app.setting (key, value, label, grp, is_public) values
  ('digest_enabled', 'true', 'Send each staff member a morning digest when there is work waiting', 'email', false),
  ('auto_lead_hours', '24', 'Hours after a saved quote with no request before it becomes a lead for Sales', 'leads', false),
  ('texts_enabled', 'true', 'Send texts about an open sale through the shared line', 'sales', false);
-- Texts about an open sale wait here for the hub gateway (the shared line).
create table app.text_outbox (
  id          uuid primary key default gen_random_uuid(),
  to_phone    text not null check (to_phone ~ '^\+[0-9]{8,15}$'),
  body        text not null check (length(body) between 2 and 480),
  staff_id    uuid references app.staff (id) on delete set null,
  staff_name  text not null,
  sale_id     uuid references app.sale (id) on delete set null,
  status      text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts    integer not null default 0,
  error       text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz
);
create index text_outbox_staff on app.text_outbox (staff_id);
create index text_outbox_sale on app.text_outbox (sale_id);
create index text_outbox_due on app.text_outbox (created_at) where status = 'queued';
alter table app.text_outbox enable row level security;
revoke all on app.text_outbox from public, anon, authenticated;
create unique index todo_source_open on app.todo (source) where done_at is null and source like 'sale\_%';

-- ---------------------------------------------------------------- the sale as the seller sees it
create function app.sale_view(s app.sale) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'token', s.token, 'status', s.status, 'kind', s.kind, 'title', s.title, 'quantity', s.quantity,
    'offer_cents', s.offer_cents, 'bonus_cents', s.bonus_cents, 'final_cents', s.final_cents, 'route', s.route, 'offered_at', s.offered_at, 'expires_at', s.expires_at, 'expired', s.status = 'offered' and s.expires_at < now(),
    'accepted_at', s.accepted_at, 'carrier', s.label_carrier, 'tracking', s.label_tracking, 'dropoff_at', s.dropoff_at, 'dropoff_address', case when s.route = 'dropoff' and s.accepted_at is not null then app.setting_text('dropoff_address_text', '') end,
    'received_at', s.received_at, 'inspected_at', s.inspected_at, 'final_offer_reason', s.final_offer_reason, 'final_offer_at', s.final_offer_at, 'return_reason', s.return_reason, 'return_tracking', s.return_tracking, 'returned_at', s.returned_at, 'paid_at', s.paid_at,
    'first_name', app.first_name(coalesce(x.name, s.contact ->> 'name')), 'email', coalesce(x.email, s.contact ->> 'email'), 'has_account', x.password_hash is not null,
    'signed', (select jsonb_build_object('at', a.signed_at, 'name', a.signer_name, 'sha256', a.sha256) from app.agreement a where a.sale_id = s.id),
    'identity', case when x.id_verified_until > now() then 'approved' else coalesce((select c.status from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,
    'identity_reason', (select c.reason from app.identity_check c where c.seller_id = s.seller_id and c.status = 'rejected' order by c.created_at desc limit 1),
    'id_required', app.setting_bool('id_check_required', true),
    'payout', (select jsonb_build_object('status', y.status, 'amount_cents', y.amount_cents, 'method', y.method, 'sent_at', y.sent_at, 'reference', right(y.reference, 6)) from app.payout y where y.sale_id = s.id and y.kind = 'payout' and y.status <> 'void' order by y.created_at desc limit 1),
    'payout_method', x.payout_method, 'methods', app.payout_methods(), 'payout_time', app.setting_text('payout_time_text', ''), 'return_days', app.setting_num('return_days', 7),
    'bill_text', case when s.status in ('offered', 'requested', 'accepted') and not exists (select 1 from app.agreement a where a.sale_id = s.id) then app.bill_of_sale_text(s, '[your name]', '[your address]', '[how you are paid]') end,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('n', d.n, 'model_name', d.model_name, 'storage', d.storage, 'quoted', g.label, 'graded', g2.label, 'unit_cents', d.unit_cents, 'final_unit_cents', d.final_unit_cents, 'note', d.grade_note,
        'lock_state', d.lock_state) order by d.n), '[]'::jsonb) from app.sale_device d join app.condition_grade g on g.id = d.quoted_condition left join app.condition_grade g2 on g2.id = d.graded_condition where d.sale_id = s.id),
    'photos', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind) order by d.created_at), '[]'::jsonb) from app.document d where d.sale_id = s.id and d.kind in ('device_photo', 'intake_photo') and d.purged_at is null),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'staff', app.first_name((select name from app.staff where id = m.staff_id))) order by m.at), '[]'::jsonb) from app.sale_message m where m.sale_id = s.id))
  from (select 1) one left join app.seller x on x.id = s.seller_id $$;
create function app.sale_public(p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select app.sale_view(s) from app.sale s where s.token = p_token and length(p_token) >= 32 $$;
-- The seller's own sale by id: another seller's sale is simply not found.
create function app.seller_sale(p_seller uuid, p_id uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select app.sale_view(s) from app.sale s where s.id = p_id and s.seller_id = p_seller $$;
create function app.sale_id_for(p_token text, p_seller uuid, p_id uuid) returns uuid language sql stable security definer set search_path = app as $$
  select s.id from app.sale s where (p_token is not null and length(p_token) >= 32 and s.token = p_token) or (p_seller is not null and p_id is not null and s.id = p_id and s.seller_id = p_seller) limit 1 $$;
-- The signed wording, for the certified copy (the caller has already resolved the sale from the link or the seller).
create function app.agreement_copy(p_sale uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('body', body, 'sha256', sha256, 'signer_name', signer_name, 'signed_at', signed_at) from app.agreement where sale_id = p_sale and kind in ('bill_of_sale', 'bulk_agreement') $$;
-- Seller actions arrive with the private link or the signed-in seller; the sale is resolved here, never trusted from the form.
create function app.seller_act(p_token text, p_seller uuid, p_id uuid, p_action text, p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v uuid := app.sale_id_for(p_token, p_seller, p_id);
begin
  if v is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  case p_action
    when 'accept' then return app.sale_accept(v, p, 'seller');
    when 'decline' then return app.sale_decline(v, p ->> 'reason');
    when 'final_accept' then return app.final_offer_decide(v, true);
    when 'final_decline' then return app.final_offer_decide(v, false);
    when 'message' then return app.sale_message_from_seller(v, p ->> 'body');
    else raise exception 'That action is not available.' using errcode = 'P0001';
  end case;
end $$;

-- The seller portal home: their sales and the requests still waiting for an offer.
create function app.seller_home(p_seller uuid) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('name', x.name, 'email', x.email, 'phone', x.phone, 'address', x.address, 'payout_method', x.payout_method, 'payout_detail', x.payout_detail, 'methods', app.payout_methods(),
    'identity', case when x.id_verified_until > now() then 'approved' else coalesce((select c.status from app.identity_check c where c.seller_id = x.id order by c.created_at desc limit 1), 'none') end,
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'status', s.status, 'offer_cents', s.offer_cents, 'final_cents', s.final_cents, 'created_at', s.created_at, 'paid_at', s.paid_at) order by s.created_at desc), '[]'::jsonb) from app.sale s where s.seller_id = x.id),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('token', l.token, 'created_at', l.created_at, 'device', l.device ->> 'model_name', 'kind', l.kind) order by l.created_at desc), '[]'::jsonb)
      from app.lead l where l.email = x.email and l.status in ('new', 'contacted', 'qualified', 'quoted') and not exists (select 1 from app.sale s where s.lead_id = l.id)),
    'paid_cents', (select coalesce(sum(y.amount_cents), 0) from app.payout y where y.seller_id = x.id and y.status = 'sent'))
  from app.seller x where x.id = p_seller and x.deleted_at is null $$;
create function app.seller_profile_save(p_seller uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_method text := p ->> 'payout_method'; v_detail text := nullif(trim(p ->> 'payout_detail'), ''); s app.seller;
begin
  select * into s from app.seller where id = p_seller and deleted_at is null for update;
  if s.id is null then raise exception 'That account was not found.' using errcode = 'P0001'; end if;
  if not exists (select 1 from jsonb_array_elements(app.payout_methods()) x where x ->> 'id' = v_method) then raise exception 'Choose how you want to be paid.' using errcode = 'P0001'; end if;
  if v_method = 'etransfer' and coalesce(v_detail, '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$' then raise exception 'The email address for your e-Transfer is required.' using errcode = 'P0001'; end if;
  if v_method = 'crypto' and length(coalesce(v_detail, '')) not between 20 and 160 then raise exception 'Your wallet address and its network are required.' using errcode = 'P0001'; end if;
  update app.seller set payout_method = v_method, payout_detail = case v_method when 'cheque' then concat_ws(', ', address ->> 'line1', address ->> 'city', address ->> 'province', address ->> 'postal') when 'cash' then null else v_detail end,
    phone = coalesce(nullif(trim(p ->> 'phone'), ''), phone) where id = p_seller;
  if s.payout_method is not null and (s.payout_method is distinct from v_method or s.payout_detail is distinct from v_detail) then
    -- a changed payout destination is a classic fraud step: tell the seller, and send any payout already prepared back to Finance
    perform app.notify('account_security_notice', s.email, jsonb_build_object('first_name', app.first_name(s.name), 'what', 'Your payout details were changed'), null);
    update app.payout set status = 'due', prepared_by = null, prepared_at = null, approved_by = null, approved_at = null where seller_id = p_seller and status in ('ready', 'approved', 'failed');
  end if;
  perform app.live_bump(array['payouts']);
  return jsonb_build_object('ok', true);
end $$;
create function app.seller_terms_accept(p_seller uuid) returns void language sql security definer set search_path = app as $$
  update app.seller set terms_version = (select max(version) from app.legal_text where code = 'terms' and status = 'approved') where id = p_seller $$;
-- Account deletion: refused while a sale is open. Sale records stay (tax and second-hand goods rules); the person is removed from them.
create function app.seller_delete(p_seller uuid) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.seller;
begin
  select * into s from app.seller where id = p_seller and deleted_at is null for update;
  if s.id is null then raise exception 'That account was not found.' using errcode = 'P0001'; end if;
  if exists (select 1 from app.sale where seller_id = p_seller and status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled')) then
    raise exception 'You have a sale in progress. Your account can be deleted once it is finished or cancelled.' using errcode = 'P0001';
  end if;
  perform app.notify('account_deleted', s.email, jsonb_build_object('first_name', app.first_name(s.name)), 'seller-deleted:' || p_seller);
  delete from app.seller_session where seller_id = p_seller;
  delete from app.seller_link where seller_id = p_seller;
  update app.document set purge_after = now() where seller_id = p_seller and purged_at is null and kind in ('id_front', 'id_back', 'device_photo');
  update app.sale set contact = '{}'::jsonb where seller_id = p_seller;
  update app.seller set email = 'deleted-' || id || '@deleted.invalid', name = null, phone = null, address = '{}'::jsonb, payout_detail = null, password_hash = null, deleted_at = now() where id = p_seller;
  insert into app.audit_log (actor, action, subject, detail) values ('seller', 'seller_deleted', p_seller::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the sale as staff see it
-- What to do next on a sale, in plain words (guided actions).
create function app.sale_next(s app.sale) returns text language sql stable security definer set search_path = app as $$
  select case s.status
    when 'requested' then 'Check the price, then send the offer'
    when 'offered' then case when s.expires_at < now() + interval '2 days' then 'Call the seller: the offer expires soon' else 'Wait for the seller, follow up by phone' end
    when 'accepted' then case when not exists (select 1 from app.agreement a where a.sale_id = s.id) then 'Waiting for the seller to sign the bill of sale' when s.route = 'dropoff' then 'Book the drop-off' else 'Send the prepaid label' end
    when 'label_sent' then 'Waiting for the parcel' when 'dropoff_booked' then 'Waiting for the drop-off'
    when 'received' then 'Inspect and grade the device'
    when 'inspected' then coalesce((app.payout_blockers(s.id))[1], 'Send the payout')
    when 'final_offer_sent' then 'Waiting for the seller to answer the final offer'
    when 'final_offer_accepted' then coalesce((app.payout_blockers(s.id))[1], 'Send the payout')
    when 'return_due' then 'Send the device back by ' || to_char(s.return_due_by, 'FMMonth FMDD')
    when 'paid_out' then 'Paid. Closes by itself after 30 days' else null end $$;
create function app.sale_row(s app.sale) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('id', s.id, 'code', s.code, 'status', s.status, 'kind', s.kind, 'title', s.title, 'quantity', s.quantity, 'offer_cents', s.offer_cents, 'final_cents', s.final_cents, 'route', s.route,
    'seller_name', coalesce((select name from app.seller where id = s.seller_id), s.contact ->> 'name'), 'owner_id', s.owner_id, 'owner_name', (select name from app.staff where id = s.owner_id),
    'created_at', s.created_at, 'updated_at', s.updated_at, 'expires_at', s.expires_at, 'received_at', s.received_at, 'next', app.sale_next(s), 'lead_id', s.lead_id) $$;
create function app.sales_list(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  with v (view, statuses) as (values ('offers', array['requested', 'offered']), ('coming', array['accepted', 'label_sent', 'dropoff_booked']), ('here', array['received', 'inspected', 'final_offer_sent', 'final_offer_accepted', 'return_due']),
    ('done', array['paid_out', 'closed']), ('ended', array['declined', 'expired', 'returned', 'cancelled']))
  select jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(app.sale_row(s) order by s.updated_at desc), '[]'::jsonb) from (select s.* from app.sale s, v where v.view = coalesce(nullif(p ->> 'view', ''), 'offers') and s.status = any (v.statuses)
      and ((p ->> 'q') is null or s.code ilike '%' || (p ->> 'q') || '%' or s.title ilike '%' || (p ->> 'q') || '%' or s.contact ->> 'name' ilike '%' || (p ->> 'q') || '%') order by s.updated_at desc limit 200) s),
    'counts', (select jsonb_object_agg(v.view, (select count(*) from app.sale s where s.status = any (v.statuses))) from v)) $$;
-- One sale, everything. Limited views: Intake does not see contact details or payout details; ID images are Finance and Admin only.
create function app.sale_get(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select app.sale_row(s) || jsonb_build_object('token', s.token, 'bonus_cents', s.bonus_cents, 'choices', s.choices, 'offered_at', s.offered_at, 'accepted_at', s.accepted_at, 'accepted_by', s.accepted_by,
    'carrier', s.label_carrier, 'tracking', s.label_tracking, 'dropoff_at', s.dropoff_at, 'inspected_at', s.inspected_at, 'final_offer_reason', s.final_offer_reason, 'return_reason', s.return_reason, 'return_due_by', s.return_due_by,
    'return_tracking', s.return_tracking, 'paid_at', s.paid_at, 'cancelled_reason', s.cancelled_reason,
    'email', case when app.role_now() = 'intake' then null else coalesce(x.email, s.contact ->> 'email') end,
    'phone', case when app.role_now() = 'intake' then null when app.role_now() in ('admin', 'finance') or s.owner_id = app.staff_now() then coalesce(x.phone, s.contact ->> 'phone') else app.mask_phone(coalesce(x.phone, s.contact ->> 'phone')) end,
    'address', case when app.role_now() = 'sales' then null else x.address end, 'seller_id', s.seller_id,
    'payout_method', x.payout_method, 'payout_detail', case when app.role_now() in ('admin', 'finance') then x.payout_detail end,
    'identity', case when x.id_verified_until > now() then 'approved' else coalesce((select c.status from app.identity_check c where c.seller_id = s.seller_id order by c.created_at desc limit 1), 'none') end,
    'signed', (select jsonb_build_object('at', a.signed_at, 'name', a.signer_name, 'sha256', a.sha256) from app.agreement a where a.sale_id = s.id),
    'blockers', to_jsonb(app.payout_blockers(s.id)),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'n', d.n, 'model_name', d.model_name, 'storage', d.storage, 'quoted_condition', d.quoted_condition, 'graded_condition', d.graded_condition, 'unit_cents', d.unit_cents,
        'final_unit_cents', d.final_unit_cents, 'imei', d.imei, 'serial', d.serial, 'lock_state', d.lock_state, 'wiped', d.wiped, 'note', d.grade_note, 'imei_check', d.imei_check, 'imei_check_note', d.imei_check_note, 'carrier_locked', d.carrier_locked,
        'graded_by', (select name from app.staff where id = d.graded_by), 'graded_at', d.graded_at) order by d.n), '[]'::jsonb) from app.sale_device d where d.sale_id = s.id),
    'grades', (select jsonb_agg(jsonb_build_object('id', id, 'label', label, 'checklist', checklist) order by sort) from app.condition_grade),
    'documents', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'at', d.created_at, 'by_staff', d.by_staff is not null) order by d.created_at), '[]'::jsonb) from app.document d
      where d.sale_id = s.id and d.purged_at is null and (d.kind not in ('id_front', 'id_back') or app.role_now() in ('admin', 'finance'))),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'kind', y.kind, 'amount_cents', y.amount_cents, 'status', y.status, 'method', y.method, 'sent_at', y.sent_at, 'reference', y.reference, 'needs_approval', y.needs_approval, 'fail_reason', y.fail_reason, 'note', y.note) order by y.created_at), '[]'::jsonb) from app.payout y where y.sale_id = s.id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('to', h.to_status, 'at', h.at, 'by', coalesce((select name from app.staff where id::text = h.actor), initcap(h.actor))) order by h.at), '[]'::jsonb) from app.sale_history h where h.sale_id = s.id),
    'notes', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'body', n.body, 'at', n.at, 'author', (select name from app.staff where id = n.author)) order by n.at desc), '[]'::jsonb) from app.sale_note n where n.sale_id = s.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'body', m.body, 'at', m.at, 'staff', (select name from app.staff where id = m.staff_id)) order by m.at), '[]'::jsonb) from app.sale_message m where m.sale_id = s.id),
    'texts', (select coalesce(jsonb_agg(jsonb_build_object('body', t.body, 'at', t.created_at, 'status', t.status, 'by', t.staff_name) order by t.created_at), '[]'::jsonb) from app.text_outbox t where t.sale_id = s.id),
    'methods', app.payout_methods(), 'dropoff_address', app.setting_text('dropoff_address_text', ''), 'limit_cents', app.setting_num('payout_finance_limit_cents', 100000))
  from app.sale s left join app.seller x on x.id = s.seller_id where s.id = (p ->> 'id')::uuid or s.code = upper(p ->> 'code') $$;
create function app.sale_assign(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
begin
  if (p ->> 'staff_id') is not null and not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active) then raise exception 'That person is not active staff.' using errcode = 'P0001'; end if;
  update app.sale set owner_id = (p ->> 'staff_id')::uuid, updated_at = now() where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
end $$;
-- The Intake board: what is on its way, what is on the bench, what must go back.
create function app.intake_queue(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'coming', (select coalesce(jsonb_agg(app.sale_row(s) order by s.updated_at desc), '[]'::jsonb) from (select * from app.sale where status in ('label_sent', 'dropoff_booked') or (status = 'accepted' and exists (select 1 from app.agreement a where a.sale_id = sale.id)) order by updated_at desc limit 100) s),
    'bench', (select coalesce(jsonb_agg(app.sale_row(s) order by s.received_at), '[]'::jsonb) from (select * from app.sale where status = 'received' order by received_at limit 100) s),
    'checks', (select coalesce(jsonb_agg(app.sale_row(s) order by s.updated_at), '[]'::jsonb) from (select * from app.sale x where status in ('inspected', 'final_offer_accepted') and exists (select 1 from app.sale_device d where d.sale_id = x.id and d.imei_check = 'pending') limit 100) s),
    'returns', (select coalesce(jsonb_agg(app.sale_row(s) order by s.return_due_by), '[]'::jsonb) from (select * from app.sale where status = 'return_due' order by return_due_by limit 100) s)) $$;

-- The whole person on a lead: every request, sale and payout under the same email address or phone number.
create function app.lead_person(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'leads', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'kind', o.kind, 'status', o.status, 'created_at', o.created_at, 'device', o.device ->> 'model_name') order by o.created_at desc), '[]'::jsonb)
      from app.lead o where o.id <> l.id and ((l.email is not null and o.email = l.email) or (l.phone is not null and o.phone = l.phone))),
    'sales', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'code', s.code, 'title', s.title, 'status', s.status, 'final_cents', coalesce(s.final_cents, s.offer_cents), 'created_at', s.created_at, 'lead', s.lead_id = l.id) order by s.created_at desc), '[]'::jsonb)
      from app.sale s where s.lead_id = l.id or (l.email is not null and (s.contact ->> 'email' = l.email or s.seller_id = (select id from app.seller where email = l.email)))),
    'consent', (select status || ' (' || basis || ')' from app.contact_consent where email = l.email and brand_id = 'buyback' and channel = 'email' order by at desc, id desc limit 1),
    'models', (select coalesce(jsonb_agg(jsonb_build_object('slug', m.slug, 'name', m.name) order by m.sort, m.name), '[]'::jsonb) from app.device_model m where m.active))
  from app.lead l where l.id = (p ->> 'id')::uuid $$;
-- Bulk assignment (Admin): many leads to one person, or back to the pool.
create function app.leads_assign_bulk(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare n integer;
begin
  if jsonb_typeof(p -> 'ids') <> 'array' or jsonb_array_length(p -> 'ids') = 0 then raise exception 'Tick at least one lead.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'ids') > 200 then raise exception 'Assign at most 200 leads at a time.' using errcode = 'P0001'; end if;
  if nullif(p ->> 'staff_id', '') is not null and not exists (select 1 from app.staff where id = (p ->> 'staff_id')::uuid and active and role in ('sales', 'admin')) then raise exception 'Choose an active Sales or Admin member.' using errcode = 'P0001'; end if;
  update app.lead set owner_id = nullif(p ->> 'staff_id', '')::uuid, claimed_at = case when nullif(p ->> 'staff_id', '') is null then null else now() end, updated_at = now()
  where id in (select x::uuid from jsonb_array_elements_text(p -> 'ids') x) and status in ('new', 'contacted', 'qualified', 'quoted');
  get diagnostics n = row_count;
  perform app.live_bump(array['leads']);
  return jsonb_build_object('ok', true, 'rows', n);
end $$;
-- The Sales dashboard: the funnel from quote to payout, speed, and who brought what.
create function app.sales_dashboard(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  with d as (select greatest(least(coalesce((p ->> 'days')::integer, 30), 365), 1) n), w as (select now() - make_interval(days => (select n from d)) since)
  select jsonb_build_object('days', (select n from d),
    'funnel', jsonb_build_object('quotes', (select count(*) from app.quote, w where created_at > since), 'leads', (select count(*) from app.lead, w where created_at > since and kind in ('sell', 'ask_us')),
      'offers', (select count(*) from app.sale, w where offered_at > since), 'accepted', (select count(*) from app.sale, w where accepted_at > since), 'received', (select count(*) from app.sale, w where received_at > since),
      'paid', (select count(*) from app.sale, w where paid_at > since), 'returned', (select count(*) from app.sale, w where returned_at > since), 'expired', (select count(*) from app.sale s, w where s.status = 'expired' and s.updated_at > since)),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from app.payout, w where status = 'sent' and sent_at > since),
    'avg_first_reply_minutes', (select round(avg(extract(epoch from first_reply_at - created_at) / 60)) from app.lead, w where created_at > since and first_reply_at is not null),
    'avg_days_to_payout', (select round(avg(extract(epoch from paid_at - accepted_at) / 86400)::numeric, 1) from app.sale, w where paid_at > since),
    'regrade_rate_pct', (select round(100.0 * count(*) filter (where graded_condition is distinct from quoted_condition) / nullif(count(*), 0)) from app.sale_device, w where graded_at > since),
    'by_person', (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'offers', offers, 'accepted', accepted, 'paid_cents', paid) order by accepted desc), '[]'::jsonb) from (
      select st.name, count(*) filter (where s.offered_at > w.since) offers, count(*) filter (where s.accepted_at > w.since) accepted, coalesce(sum(s.final_cents) filter (where s.paid_at > w.since), 0) paid
      from app.sale s join app.staff st on st.id = s.owner_id, w group by st.name) q),
    'by_source', (select coalesce(jsonb_agg(jsonb_build_object('source', src, 'leads', n, 'accepted', won) order by n desc), '[]'::jsonb) from (
      select coalesce(nullif(l.utm ->> 'source', ''), l.source) src, count(*) n, count(*) filter (where exists (select 1 from app.sale s where s.lead_id = l.id and s.accepted_at is not null)) won from app.lead l, w where l.created_at > w.since group by 1 order by 2 desc limit 12) q)) $$;
-- View-as, read only: an Admin sees a seller's portal exactly as the seller does. Every use is in the audit log.
create function app.seller_view(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v uuid := (p ->> 'seller_id')::uuid;
begin
  if not exists (select 1 from app.seller where id = v) then raise exception 'That seller was not found.' using errcode = 'P0001'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'view_as_seller', v::text, '{}'::jsonb);
  return jsonb_build_object('home', app.seller_home(v), 'sales', (select coalesce(jsonb_agg(app.sale_view(s) order by s.created_at desc), '[]'::jsonb) from app.sale s where s.seller_id = v));
end $$;

-- ---------------------------------------------------------------- texts through the hub gateway (the shared line)
-- A transactional text about an open sale. Signed with the sender's first name; no business name (owner rule).
create function app.sale_text_send(p jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; v_phone text; v_name text := app.first_name((select name from app.staff where id = app.staff_now())); v_body text := trim(coalesce(p ->> 'body', ''));
begin
  select * into s from app.sale where id = (p ->> 'id')::uuid;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if not app.setting_bool('texts_enabled', true) then raise exception 'Texts are switched off in Settings.' using errcode = 'P0001'; end if;
  if s.status in ('closed', 'declined', 'expired', 'returned', 'cancelled') then raise exception 'This sale is finished. Texts go out only about an open sale.' using errcode = 'P0001'; end if;
  v_phone := coalesce((select phone from app.seller where id = s.seller_id), s.contact ->> 'phone');
  if v_phone is null or v_phone !~ '^\+[0-9]{8,15}$' then raise exception 'This seller has no mobile number on file.' using errcode = 'P0001'; end if;
  if length(v_body) < 2 or length(v_body) > 400 then raise exception 'Write a message of up to 400 characters.' using errcode = 'P0001'; end if;
  if v_body ~* 'buyback' then raise exception 'Leave the business name out of a text. Sign with your own name: it is added for you.' using errcode = 'P0001'; end if;
  if (select count(*) from app.text_outbox where to_phone = v_phone and created_at > now() - interval '1 day') >= 5 then raise exception 'This seller already got five texts today. Call or email instead.' using errcode = 'P0001'; end if;
  insert into app.text_outbox (to_phone, body, staff_id, staff_name, sale_id) values (v_phone, v_body || ' - ' || v_name, app.staff_now(), v_name, s.id);
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true);
end $$;
create function app.texts_due(p_limit integer) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_phone, 'body', body, 'staff_id', staff_id)), '[]'::jsonb) from (select * from app.text_outbox where status = 'queued' and attempts < 5 order by created_at limit least(p_limit, 50)) t $$;
create function app.texts_result(p jsonb) returns void language sql security definer set search_path = app as $$
  update app.text_outbox t set attempts = t.attempts + 1, status = case when (r ->> 'ok')::boolean then 'sent' when t.attempts >= 4 or (r ->> 'final')::boolean then 'failed' else 'queued' end,
    sent_at = case when (r ->> 'ok')::boolean then now() end, error = left(r ->> 'error', 200)
  from jsonb_array_elements(p) r where t.id = (r ->> 'id')::uuid $$;

-- ---------------------------------------------------------------- the sale timers (minute tick)
create function app.sales_tick() returns jsonb
language plpgsql security definer set search_path = app as $$
declare s app.sale; y record; n_rem integer := 0; n_exp integer := 0; n_late integer := 0; n_final integer := 0; n_closed integer := 0; n_auto integer := 0; q record;
begin
  -- offer reminder, once, a set number of hours before the last day
  for s in select * from app.sale where status = 'offered' and reminded_at is null and expires_at > now() and expires_at < now() + make_interval(hours => app.setting_num('offer_reminder_hours', 48)::integer) and offered_at < now() - interval '12 hours' loop
    update app.sale set reminded_at = now() where id = s.id;
    perform app.notify('offer_reminder', app.sale_email(s), app.sale_vars(s), 'offer-reminder:' || s.id || ':' || s.expires_at::date);
    n_rem := n_rem + 1;
  end loop;
  -- expiry: the seller is told, and the request goes back to the open pool as a lead to follow up
  for s in select * from app.sale where status = 'offered' and expires_at < now() for update skip locked loop
    update app.sale set status = 'expired' where id = s.id;
    perform app.notify('offer_expired', app.sale_email(s), app.sale_vars(s), 'offer-expired:' || s.id || ':' || s.expires_at::date);
    if s.lead_id is not null then
      update app.lead set status = 'contacted', owner_id = null, claimed_at = null, next_step = 'Offer expired: call and reopen it', closed_at = null, outcome_reason = null, updated_at = now() where id = s.lead_id;
      insert into app.lead_note (lead_id, body, kind) values (s.lead_id, 'The offer of ' || app.money(s.offer_cents) || ' expired without an answer.', 'status');
    else
      insert into app.lead (name, email, phone, source, brand_id, kind, form, device, value_cents, status, next_step, intent_score, intent_level)
      values (s.contact ->> 'name', s.contact ->> 'email', s.contact ->> 'phone', 'expired offer', 'buyback', 'sell', 'auto', jsonb_build_object('model_name', s.title), s.offer_cents, 'contacted', 'Offer expired: call and reopen it', 50, 'warm');
    end if;
    n_exp := n_exp + 1;
  end loop;
  -- final offer: one reminder half way, then a call for Sales when the window closes (never decided for the seller)
  for s in select * from app.sale where status = 'final_offer_sent' and final_offer_reminded_at is null and final_offer_at < now() - make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer / 2, 1)) loop
    update app.sale set final_offer_reminded_at = now() where id = s.id;
    perform app.notify('final_offer_reminder', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('answer_by', app.day_text(s.final_offer_at + make_interval(days => greatest(app.setting_num('final_offer_days', 7)::integer, 1)))), 'final-reminder:' || s.id);
    insert into app.todo (title, due, priority, source, kind, role, url, assignee) values ('Call about the final offer on ' || s.code, (now() at time zone 'America/Toronto')::date, 1, 'sale_final:' || s.id, 'sale', 'sales', '/staff/sales/' || s.id, s.owner_id) on conflict do nothing;
    n_final := n_final + 1;
  end loop;
  -- a payout older than the promise: Finance and Admin are told once
  for y in select p.id, p.sale_id, p.amount_cents from app.payout p where p.status in ('due', 'ready', 'approved') and p.kind = 'payout' and p.late_alerted_at is null
      and p.due_at < now() - make_interval(hours => app.setting_num('payout_promise_hours', 24)::integer) and array_length(app.payout_blockers(p.sale_id), 1) is null loop
    update app.payout set late_alerted_at = now() where id = y.id;
    select * into s from app.sale where id = y.sale_id;
    perform app.notify_staff('staff_payout_late', array['finance'], app.sale_vars(s) || jsonb_build_object('amount', app.money(y.amount_cents)), 'A payout is past the promised time: ' || s.code, '/staff/payouts', 'urgent', 'payout-late:' || y.id);
    n_late := n_late + 1;
  end loop;
  -- paid sales close after 30 days (the window for a failed e-Transfer to come back)
  update app.sale set status = 'closed', closed_at = now() where status = 'paid_out' and paid_at < now() - interval '30 days';
  get diagnostics n_closed = row_count;
  -- auto leads: a quote someone asked us to email, with no request after a day, becomes a lead for Sales
  for q in select qt.*, m.name model_name, m.slug, g.label condition_label from app.quote qt join app.device_model m on m.id = qt.model_id join app.condition_grade g on g.id = qt.condition
      where qt.contact_email is not null and qt.continue_sent_at is not null and qt.created_at < now() - make_interval(hours => greatest(app.setting_num('auto_lead_hours', 24)::integer, 1)) and qt.created_at > now() - interval '14 days'
        and not exists (select 1 from app.lead l where l.quote_id = qt.id) and not exists (select 1 from app.email_suppression e where e.address = qt.contact_email) loop
    insert into app.lead (email, source, brand_id, kind, form, quote_id, device, value_cents, visitor, intent_score, intent_level, first_reply_due_at, next_step)
    values (q.contact_email, 'saved quote', 'buyback', 'sell', 'auto', q.id, jsonb_build_object('model', q.slug, 'model_name', q.model_name, 'storage', q.storage, 'condition', q.condition, 'condition_label', q.condition_label, 'quantity', q.quantity),
      q.unit_price_cents * q.quantity, q.visitor, 40, 'warm', now() + make_interval(mins => app.setting_num('first_reply_minutes', 120)::integer), 'Saved a quote and did not finish: email the offer');
    n_auto := n_auto + 1;
  end loop;
  if n_rem + n_exp + n_late + n_final + n_closed + n_auto > 0 then perform app.live_bump(array['sales', 'leads', 'payouts', 'todos']); end if;
  return jsonb_build_object('reminded', n_rem, 'expired', n_exp, 'final_reminded', n_final, 'late', n_late, 'closed', n_closed, 'auto_leads', n_auto);
end $$;

-- ---------------------------------------------------------------- staff digests (daily, only when there is something to do)
create function app.digests_send() returns integer
language plpgsql security definer set search_path = app as $$
declare st record; v jsonb; n integer := 0; v_role text; v_items jsonb; v_day text := to_char(now() at time zone 'America/Toronto', 'YYYY-MM-DD');
begin
  if not app.setting_bool('digest_enabled', true) then return 0; end if;
  for st in select * from app.staff where active loop
    v_role := case when st.owner then 'admin' else st.role end;
    v_items := case v_role
      when 'sales' then (select jsonb_agg(x) from (values
        (jsonb_build_object('label', 'Leads in the open pool', 'count', (select count(*) from app.lead where owner_id is null and status in ('new', 'contacted', 'qualified', 'quoted')), 'path', '/staff/leads?scope=pool')),
        (jsonb_build_object('label', 'Your leads waiting for a reply', 'count', (select count(*) from app.lead where owner_id = st.id and status = 'new'), 'path', '/staff/leads?scope=mine')),
        (jsonb_build_object('label', 'Offers that expire in two days', 'count', (select count(*) from app.sale where status = 'offered' and expires_at < now() + interval '2 days'), 'path', '/staff/sales')),
        (jsonb_build_object('label', 'Final offers waiting for the seller', 'count', (select count(*) from app.sale where status = 'final_offer_sent'), 'path', '/staff/sales?view=here'))) t (x))
      when 'intake' then (select jsonb_agg(x) from (values
        (jsonb_build_object('label', 'Accepted offers waiting for a label or a drop-off time', 'count', (select count(*) from app.sale s where s.status = 'accepted' and exists (select 1 from app.agreement a where a.sale_id = s.id)), 'path', '/staff/intake')),
        (jsonb_build_object('label', 'Devices on the bench to inspect', 'count', (select count(*) from app.sale where status = 'received'), 'path', '/staff/intake')),
        (jsonb_build_object('label', 'Devices to send back', 'count', (select count(*) from app.sale where status = 'return_due'), 'path', '/staff/intake'))) t (x))
      when 'finance' then (select jsonb_agg(x) from (values
        (jsonb_build_object('label', 'Payouts to send', 'count', (select count(*) from app.payout where status in ('due', 'ready', 'approved', 'failed')), 'path', '/staff/payouts')),
        (jsonb_build_object('label', 'IDs to review', 'count', (select count(*) from app.identity_check where status = 'pending'), 'path', '/staff/identity')),
        (jsonb_build_object('label', 'Days not yet reconciled (last 7)', 'count', (select count(distinct (sent_at at time zone 'America/Toronto')::date) from app.payout y where status = 'sent' and sent_at > now() - interval '7 days' and not exists (select 1 from app.payout_day d where d.day = (y.sent_at at time zone 'America/Toronto')::date)), 'path', '/staff/payouts?view=days'))) t (x))
      else (select jsonb_agg(x) from (values
        (jsonb_build_object('label', 'Open leads', 'count', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')), 'path', '/staff/leads')),
        (jsonb_build_object('label', 'Sales in progress', 'count', (select count(*) from app.sale where status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled')), 'path', '/staff/sales')),
        (jsonb_build_object('label', 'Payouts waiting for your approval', 'count', (select count(*) from app.payout where status = 'ready' and needs_approval), 'path', '/staff/payouts?view=approve')),
        (jsonb_build_object('label', 'Payouts to send', 'count', (select count(*) from app.payout where status in ('due', 'ready', 'approved', 'failed')), 'path', '/staff/payouts')),
        (jsonb_build_object('label', 'Data health findings', 'count', (select coalesce(sum(dh.found), 0) from app.data_health dh), 'path', '/admin/health')),
        (jsonb_build_object('label', 'Site checks failing', 'count', (select count(*) from app.site_check where not ok), 'path', '/admin/health'))) t (x)) end;
    v_items := (select coalesce(jsonb_agg(jsonb_build_object('label', x ->> 'label', 'count', x ->> 'count', 'url', 'https://buybackprogram.ca' || (x ->> 'path'))), '[]'::jsonb) from jsonb_array_elements(v_items) x where (x ->> 'count')::integer > 0);
    continue when jsonb_array_length(v_items) = 0;
    v := jsonb_build_object('first_name', app.first_name(st.name), 'day', app.day_text(now()), 'items', v_items, 'item_count', jsonb_array_length(v_items)::text);
    perform app.notify('staff_digest_' || v_role, st.email, v, 'digest:' || st.id || ':' || v_day);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- data health (nightly): records that do not add up
create table app.data_health (
  code       text primary key,
  label      text not null,
  found      integer not null default 0,
  sample     jsonb not null default '[]'::jsonb,
  checked_at timestamptz
);
alter table app.data_health enable row level security;
revoke all on app.data_health from public, anon, authenticated;
insert into app.data_health (code, label) values
  ('accepted_unsigned', 'Accepted more than two days ago and the bill of sale is still unsigned'),
  ('accepted_no_route', 'Signed more than two days ago with no label and no drop-off time'),
  ('bench_slow', 'Received more than two days ago and not inspected'),
  ('paid_without_payout', 'Marked paid out with no sent payout in the ledger'),
  ('payout_amount_mismatch', 'The sent payout differs from the settled price'),
  ('device_without_number', 'Inspected with no IMEI or serial number'),
  ('return_overdue', 'A return is past its promised day'),
  ('won_without_sale', 'A lead marked won with no sale'),
  ('files_not_purged', 'Files past their purge date still in storage'),
  ('day_unmatched', 'A reconciled day that does not match the bank');
create function app.data_health_run() returns jsonb
language plpgsql security definer set search_path = app as $$
declare c record; v_n integer; v_s jsonb; v_before integer; v_total integer := 0;
begin
  for c in select * from app.data_health loop
    v_before := c.found;
    case c.code
      when 'accepted_unsigned' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select code, row_number() over () rn from app.sale s where status = 'accepted' and accepted_at < now() - interval '2 days' and not exists (select 1 from app.agreement a where a.sale_id = s.id)) q;
      when 'accepted_no_route' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select code, row_number() over () rn from app.sale s where status = 'accepted' and exists (select 1 from app.agreement a where a.sale_id = s.id and a.signed_at < now() - interval '2 days')) q;
      when 'bench_slow' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select code, row_number() over () rn from app.sale where status = 'received' and received_at < now() - interval '2 days') q;
      when 'paid_without_payout' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select code, row_number() over () rn from app.sale s where status in ('paid_out', 'closed') and not exists (select 1 from app.payout y where y.sale_id = s.id and y.status = 'sent' and y.kind = 'payout')) q;
      when 'payout_amount_mismatch' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select s.code, row_number() over () rn from app.sale s join app.payout y on y.sale_id = s.id and y.kind = 'payout' and y.status = 'sent' where y.amount_cents <> s.final_cents) q;
      when 'device_without_number' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select s.code, row_number() over () rn from app.sale_device d join app.sale s on s.id = d.sale_id where d.graded_at is not null and d.imei is null and d.serial is null) q;
      when 'return_overdue' then select count(*), coalesce(jsonb_agg(code) filter (where rn <= 5), '[]') into v_n, v_s from (select code, row_number() over () rn from app.sale where status = 'return_due' and return_due_by < (now() at time zone 'America/Toronto')::date) q;
      when 'won_without_sale' then select count(*), coalesce(jsonb_agg(id) filter (where rn <= 5), '[]') into v_n, v_s from (select l.id, row_number() over () rn from app.lead l where l.status = 'won' and l.kind = 'sell' and not exists (select 1 from app.sale s where s.lead_id = l.id)) q;
      when 'files_not_purged' then select count(*), '[]'::jsonb into v_n, v_s from app.document where purged_at is null and purge_after < now() - interval '1 day';
      when 'day_unmatched' then select count(*), coalesce(jsonb_agg(day) filter (where rn <= 5), '[]') into v_n, v_s from (select day, row_number() over () rn from app.payout_day where not matched) q;
      else v_n := 0; v_s := '[]'::jsonb;
    end case;
    update app.data_health set found = v_n, sample = v_s, checked_at = now() where code = c.code;
    v_total := v_total + v_n;
    if v_n > 0 and v_before = 0 then
      insert into app.todo (title, detail, due, priority, source, kind, role, url) values ('Data health: ' || c.label, v_n || ' found. Examples: ' || left(v_s::text, 300), (now() at time zone 'America/Toronto')::date, 2, 'sale_health:' || c.code, 'health', 'admin', '/admin/health') on conflict do nothing;
    elsif v_n = 0 then update app.todo set done_at = now() where source = 'sale_health:' || c.code and done_at is null;
    end if;
  end loop;
  perform app.live_bump(array['todos']);
  return jsonb_build_object('found', v_total);
end $$;
create function app.data_health_list(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'label', label, 'found', found, 'sample', sample, 'checked_at', checked_at) order by found desc, label), '[]'::jsonb) from app.data_health $$;

-- ---------------------------------------------------------------- the hub: sales as orders, payouts as money, callers on sales
create function app.internal_orders(p_limit integer, p_after_at timestamptz, p_after_id text, p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(row order by at desc, id desc), '[]'::jsonb) from (
    select s.created_at at, s.id::text id, jsonb_build_object('id', s.id, 'kind', 'sale', 'number', s.code, 'status', s.status,
      'status_group', case when s.status in ('requested') then 'new' when s.status in ('offered', 'final_offer_sent', 'label_sent', 'dropoff_booked') then 'waiting' when s.status in ('paid_out', 'closed') then 'done'
        when s.status in ('declined', 'expired', 'returned', 'cancelled') then 'cancelled' else 'active' end,
      'placed_at', s.created_at, 'starts_at', s.accepted_at, 'ends_at', coalesce(s.paid_at, s.returned_at), 'customer_id', s.seller_id, 'customer_name', coalesce((select name from app.seller where id = s.seller_id), s.contact ->> 'name'),
      'total_cents', coalesce(s.final_cents, s.offer_cents), 'paid_cents', coalesce((select sum(amount_cents) from app.payout y where y.sale_id = s.id and y.status = 'sent'), 0)::integer,
      'balance_cents', (case when s.status in ('declined', 'expired', 'returned', 'cancelled') then 0 else coalesce(s.final_cents, s.offer_cents) - coalesce((select sum(amount_cents) from app.payout y where y.sale_id = s.id and y.status = 'sent'), 0) end)::integer,
      'currency', 'CAD', 'assignee_staff_id', s.owner_id, 'url', '/staff/sales/' || s.id) row
    from app.sale s where ((p ->> 'status') is null or s.status = p ->> 'status') and (p_after_at is null or (s.created_at, s.id::text) < (p_after_at, p_after_id))
    order by s.created_at desc, s.id::text desc limit least(greatest(p_limit, 1), 200) + 1) x $$;
-- Money for the hub. BuyBack pays out, so gross and net are zero and payouts carry the figures; outstanding is what is due to sellers.
create function app.internal_money(p_from date, p_to date, p_by_day boolean) returns jsonb
language sql stable security definer set search_path = app as $$
  with days as (select (sent_at at time zone 'America/Toronto')::date as day, sum(amount_cents)::integer cents, count(distinct sale_id)::integer n, jsonb_object_agg(coalesce(method, 'other'), 0) m
      from app.payout where status = 'sent' and (sent_at at time zone 'America/Toronto')::date between p_from and p_to group by 1),
    due as (select coalesce(sum(amount_cents), 0)::integer cents from app.payout where status in ('due', 'ready', 'approved', 'failed')),
    meth as (select coalesce(jsonb_object_agg(method, cents), '{}'::jsonb) m from (select coalesce(method, 'other') method, sum(amount_cents)::integer cents from app.payout where status = 'sent' and (sent_at at time zone 'America/Toronto')::date between p_from and p_to group by 1) q)
  select case when p_by_day then (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'currency', 'CAD', 'gross_cents', 0, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 0, 'payouts_cents', cents, 'outstanding_cents', 0,
      'orders_count', n, 'average_order_cents', case when n > 0 then cents / n else 0 end, 'by_method', '{}'::jsonb) order by day), '[]'::jsonb) from days)
    else (select jsonb_build_object('currency', 'CAD', 'gross_cents', 0, 'refunds_cents', 0, 'fees_cents', 0, 'net_cents', 0, 'payouts_cents', coalesce(sum(cents), 0)::integer, 'outstanding_cents', (select cents from due),
      'orders_count', coalesce(sum(n), 0)::integer, 'average_order_cents', case when coalesce(sum(n), 0) > 0 then (sum(cents) / sum(n))::integer else 0 end, 'by_method', (select m from meth)) from days) end $$;
create or replace function app.internal_counts() returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('leads_open', (select count(*) from app.lead where status in ('new', 'contacted', 'qualified', 'quoted')), 'leads_unassigned', (select count(*) from app.lead where owner_id is null and status = 'new'),
    'todos_open', (select count(*) from app.todo where done_at is null), 'alerts_open', (select count(*) from app.site_check where not ok),
    'orders_open', (select count(*) from app.sale where status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled')),
    'payouts_due', (select count(*) from app.payout where status in ('due', 'ready', 'approved', 'failed')), 'devices_to_inspect', (select count(*) from app.sale where status = 'received'),
    'quotes_today', (select count(*) from app.quote where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto')) $$;
create or replace function app.internal_action(p_staff uuid, p_action text, p_target jsonb, p_params jsonb) returns jsonb
language plpgsql security definer set search_path = app as $$
declare v_role text; v jsonb := coalesce(p_params, '{}'::jsonb) || jsonb_build_object('id', p_target ->> 'id');
begin
  select case when owner then 'admin' else role end into v_role from app.staff where id = p_staff and active;
  if v_role is null then raise exception 'You do not have access.' using errcode = '42501'; end if;
  perform set_config('app.staff_id', p_staff::text, true);
  perform set_config('app.staff_role', v_role, true);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'hub_action', p_action, jsonb_build_object('target', p_target ->> 'id'));
  case p_action
    when 'todo.close' then return app.todo_close(v);
    when 'todo.assign' then return app.todo_assign(v);
    when 'todo.snooze' then return app.todo_snooze(v);
    when 'lead.assign' then return app.lead_assign(v);
    when 'lead.note' then return app.lead_note_add(v || jsonb_build_object('body', p_params ->> 'note', 'kind', 'note'));
    when 'lead.status' then return app.lead_set_status(v);
    when 'order.note' then return app.sale_note_add(v || jsonb_build_object('body', p_params ->> 'note'));
    else raise exception 'That action is not available.' using errcode = 'P0001';
  end case;
end $$;
-- The shared line: a caller is ours when they are on a lead or on a sale. The newest open item decides the default.
create or replace function app.customer_lookup(p_phone text) returns jsonb
language sql stable security definer set search_path = app as $$
  with items as (
    select 'lead' kind, l.id, l.status, case l.kind when 'sell' then 'Sell request: ' || coalesce(l.device ->> 'model_name', 'device') when 'bulk' then 'Bulk enquiry' else 'Enquiry' end title, l.created_at, '/staff/leads/' || l.id url, l.name,
      l.status in ('new', 'contacted', 'qualified', 'quoted') open from app.lead l where l.phone = p_phone
    union all
    select 'sale', s.id, s.status, 'Sale ' || s.code || ': ' || s.title, s.created_at, '/staff/sales/' || s.id, coalesce(x.name, s.contact ->> 'name'), s.status not in ('closed', 'paid_out', 'declined', 'expired', 'returned', 'cancelled')
    from app.sale s left join app.seller x on x.id = s.seller_id where x.phone = p_phone or s.contact ->> 'phone' = p_phone)
  select case when count(*) = 0 then jsonb_build_object('found', false) else jsonb_build_object('found', true, 'name', (array_agg(name order by created_at desc))[1], 'last_open_at', max(created_at) filter (where open),
    'items', jsonb_agg(jsonb_build_object('kind', kind, 'id', id, 'status', status, 'title', title, 'created_at', created_at, 'url', url) order by open desc, created_at desc)) end from items $$;

-- Today, for every role: its own queue counts beside the R1 numbers.
create or replace function app.today(p jsonb) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object(
    'leads', (app.leads_list('{}'::jsonb) -> 'counts'),
    'leads_today', (select count(*) from app.lead where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'quotes_today', (select count(*) from app.quote where created_at >= date_trunc('day', now() at time zone 'America/Toronto') at time zone 'America/Toronto'),
    'quotes_7d', (select count(*) from app.quote where created_at > now() - interval '7 days'),
    'leads_7d', (select count(*) from app.lead where created_at > now() - interval '7 days'),
    'todos_open', (select count(*) from app.todo where done_at is null and (snoozed_until is null or snoozed_until < now()) and (role is null or role = app.role_now() or app.role_now() = 'admin')),
    'alerts_unread', (select count(*) from app.alert where staff_id = app.staff_now() and read_at is null),
    'visitors_live', (select count(*) from app.visitor_session where last_at > now() - interval '5 minutes' and not ended),
    'checks_failing', (select count(*) from app.site_check where not ok),
    'sales', (select jsonb_build_object('offers', count(*) filter (where status in ('requested', 'offered')), 'coming', count(*) filter (where status in ('accepted', 'label_sent', 'dropoff_booked')),
      'bench', count(*) filter (where status = 'received'), 'final_offers', count(*) filter (where status = 'final_offer_sent'), 'returns', count(*) filter (where status = 'return_due'),
      'paid_7d', count(*) filter (where paid_at > now() - interval '7 days')) from app.sale),
    'payouts', (select jsonb_build_object('due', count(*) filter (where status in ('due', 'ready', 'approved', 'failed')), 'due_cents', coalesce(sum(amount_cents) filter (where status in ('due', 'ready', 'approved', 'failed')), 0),
      'to_approve', count(*) filter (where status = 'ready' and needs_approval), 'sent_7d_cents', coalesce(sum(amount_cents) filter (where status = 'sent' and sent_at > now() - interval '7 days'), 0)) from app.payout),
    'ids_pending', (select count(*) from app.identity_check where status = 'pending'),
    'by_source', (select coalesce(jsonb_agg(jsonb_build_object('source', src, 'leads', n, 'won', won)), '[]'::jsonb) from (
      select coalesce(nullif(utm ->> 'source', ''), source) src, count(*) n, count(*) filter (where status = 'won') won from app.lead where created_at > now() - interval '30 days' group by 1 order by 2 desc limit 10) s),
    'newest', case when app.role_now() in ('admin', 'sales') then (select coalesce(jsonb_agg(app.lead_row(l) order by l.created_at desc), '[]'::jsonb) from (select * from app.lead where status = 'new' order by created_at desc limit 5) l) else '[]'::jsonb end) $$;

-- The seller's request page now knows whether an offer exists and whether the quote can be accepted at once.
create or replace function app.my_request(p_token text) returns jsonb
language sql stable security definer set search_path = app as $$
  select jsonb_build_object('kind', l.kind, 'created_at', l.created_at, 'device', l.device, 'company', l.company, 'first_name', split_part(coalesce(l.name, ''), ' ', 1),
    'status', case when l.status in ('won') then 'accepted' when l.status in ('lost', 'spam') then 'closed' when l.first_reply_at is not null then 'replied' else 'received' end,
    'quote', case when l.quote_id is null then null else app.quote_get(l.quote_id) end,
    'sale_token', (select s.token from app.sale s where s.lead_id = l.id and s.status <> 'requested'),
    'can_accept_now', l.kind = 'sell' and l.email is not null and app.setting_bool('accept_now_enabled', true) and not exists (select 1 from app.sale s where s.lead_id = l.id)
      and exists (select 1 from app.quote q where q.id = l.quote_id and q.valid_until > now() and q.quantity <= 9))
  from app.lead l where l.token = p_token and length(p_token) >= 32 $$;

-- Housekeeping: sign-in links and sessions that have ended.
create or replace function app.purge_small() returns void language plpgsql security definer set search_path = app as $$
begin
  delete from app.idempotency where until_at < now();
  delete from app.sso_jti where expires_at < now();
  perform app.rate_limit_purge();
  delete from app.visitor_signal where at < now() - interval '13 months';
  delete from app.visitor_session where last_at < now() - interval '13 months';
  delete from app.seller_session where expires_at < now();
  delete from app.seller_link where expires_at < now() - interval '1 day';
  delete from app.text_outbox where created_at < now() - interval '13 months';
end $$;

insert into app.site_check (code, name) values ('payouts_late', 'Payouts go out inside the promised time'), ('texts_stale', 'Texts are leaving through the shared line');
create or replace function app.site_checks_run() returns jsonb
language plpgsql security definer set search_path = app as $$
declare c record; v_ok boolean; v_detail text;
begin
  for c in select * from app.site_check loop
    v_detail := null;
    case c.code
      when 'tick' then v_ok := true;
      when 'outbox_stale' then
        select count(*) = 0, count(*) || ' emails have waited more than 15 minutes.' into v_ok, v_detail from app.notification_outbox where status = 'queued' and send_after < now() - interval '15 minutes';
      when 'prices_stale' then
        select count(*) filter (where dp.set_on < current_date - app.setting_num('price_max_age_days', 14)::integer) = 0, count(*) filter (where dp.set_on < current_date - app.setting_num('price_max_age_days', 14)::integer) || ' prices are past the review window and show as "ask us".'
          into v_ok, v_detail from app.device_price dp where dp.active;
      when 'leads_unanswered' then
        select count(*) = 0, count(*) || ' leads have passed the first reply target.' into v_ok, v_detail from app.lead where status = 'new' and first_reply_at is null and first_reply_due_at < now() - interval '30 minutes';
      when 'jobs' then
        select count(*) = 0, coalesce(string_agg(name, ', '), '') || ' failed on the last run.' into v_ok, v_detail from app.job_run where not ok;
      when 'payouts_late' then
        select count(*) = 0, count(*) || ' payouts are past the promised time.' into v_ok, v_detail from app.payout p where p.status in ('due', 'ready', 'approved') and p.kind = 'payout'
          and p.due_at < now() - make_interval(hours => app.setting_num('payout_promise_hours', 24)::integer) and array_length(app.payout_blockers(p.sale_id), 1) is null;
      when 'texts_stale' then
        select count(*) = 0, count(*) || ' texts have waited more than 15 minutes or failed today.' into v_ok, v_detail from app.text_outbox where (status = 'queued' and created_at < now() - interval '15 minutes') or (status = 'failed' and created_at > now() - interval '1 day');
      else v_ok := true;
    end case;
    if v_ok is distinct from c.ok then
      update app.site_check set ok = v_ok, detail = case when v_ok then null else v_detail end, since = now(), checked_at = now(), alerted_at = now() where code = c.code;
      perform app.notify_staff(case when v_ok then 'staff_site_recovered' when c.code = 'jobs' then 'staff_job_failed' else 'staff_site_alert' end, array[]::text[],
        jsonb_build_object('check_name', c.name, 'check_code', c.code, 'detail', coalesce(v_detail, 'Passing again.'), 'since', to_char(now() at time zone 'America/Toronto', 'Mon FMDD, FMHH12:MI a.m.')),
        case when v_ok then 'Recovered: ' else 'Site alert: ' end || c.name, '/admin/health', case when v_ok then 'normal' else 'urgent' end, 'site-check:' || c.code || ':' || to_char(now(), 'YYYYMMDDHH24'));
    else
      update app.site_check set checked_at = now(), detail = case when v_ok then null else v_detail end where code = c.code;
    end if;
  end loop;
  return (select jsonb_agg(jsonb_build_object('code', code, 'ok', ok)) from app.site_check);
end $$;
update app.schema_marker set version = 17, applied_at = now();

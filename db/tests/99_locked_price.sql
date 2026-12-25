-- 0101: the estimator and an offer give one price for a carrier-locked device, from the same settings.
select test.suite('locked price');
select set_config('lp.began', clock_timestamp()::text, false);
update app.device_price set set_on = current_date, active = true;
create function pg_temp.lp_quote(p_locked boolean) returns jsonb language sql as $$ select app.quote_make(jsonb_build_object('model', 'iphone-13', 'storage', '128GB', 'condition', 'good', 'carrier_locked', p_locked)) $$;
create function pg_temp.lp_table(p_locked boolean) returns integer language sql as $$ select p.price_cents from app.device_model m, app.price_for(m.id, '128GB', 'good', p_locked) p where m.slug = 'iphone-13' $$;
-- a request with a quote, ended or not; then the offer Sales make for it: the price for each device and its lock
create function pg_temp.lp_offer(p_key text, p_locked boolean, p_ended boolean, p jsonb default '{}') returns text language plpgsql as $$
declare v_lead uuid;
begin
  v_lead := (app.lead_capture(jsonb_build_object('kind', 'sell', 'name', 'Lou Locked', 'email', p_key || '@example.test', 'dedupe_key', p_key, 'quote_id', pg_temp.lp_quote(p_locked) ->> 'quote_id')) ->> 'id')::uuid;
  if p_ended then update app.quote set valid_until = now() - interval '1 day' where id = (select quote_id from app.lead where id = v_lead); end if;
  perform app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'offer_create', p || jsonb_build_object('lead_id', v_lead));
  return (select d.unit_cents || case when d.carrier_locked then ' locked' else ' unlocked' end from app.sale s join app.sale_device d on d.sale_id = s.id where s.lead_id = v_lead);
end $$;
select test.ok('a locked device costs less than an unlocked one', pg_temp.lp_table(true) < pg_temp.lp_table(false));
select test.eq('the estimator gives the one locked price', (pg_temp.lp_quote(true) ->> 'unit_price_cents')::integer, pg_temp.lp_table(true));
select test.eq('and the table price unlocked', (pg_temp.lp_quote(false) ->> 'unit_price_cents')::integer, pg_temp.lp_table(false));
select test.eq('an offer on a quote that holds pays the quote', pg_temp.lp_offer('lp1', true, false), pg_temp.lp_table(true) || ' locked');
select test.eq('an offer after the quote ended pays the locked price, not the full one', pg_temp.lp_offer('lp2', true, true), pg_temp.lp_table(true) || ' locked');
select test.eq('an unlocked one keeps the table price', pg_temp.lp_offer('lp3', false, true), pg_temp.lp_table(false) || ' unlocked');
select test.eq('a quote for an unlocked phone does not price a locked one', pg_temp.lp_offer('lp4', false, false, '{"carrier_locked":true}'), pg_temp.lp_table(true) || ' locked');
select test.eq('nor the other way', pg_temp.lp_offer('lp5', true, false, '{"carrier_locked":false}'), pg_temp.lp_table(false) || ' unlocked');
select test.throws('the margin of Sales counts from the locked price', format($$select pg_temp.lp_offer('lp6', true, true, '{"unit_cents":%s}')$$, pg_temp.lp_table(false) + 5000), 'Ask an Admin');
create temp table lp_keep as select value from app.setting where key = 'carrier_locked_multiplier';
update app.setting set value = '0.80' where key = 'carrier_locked_multiplier';
select test.eq('a new factor in Settings moves both', pg_temp.lp_offer('lp7', true, true), (pg_temp.lp_quote(true) ->> 'unit_price_cents') || ' locked');
select test.ok('to a lower price', pg_temp.lp_table(true) < pg_temp.lp_table(false) * 0.82);
update app.setting set value = (select value from lp_keep) where key = 'carrier_locked_multiplier';
select test.eq('a device with no current price has none, locked or not', (select p.price_cents from app.device_model m, app.price_for(m.id, '9TB', 'good', true) p where m.slug = 'iphone-13'), null);
-- leave no waiting lead and no queued mail behind: the smoke test's own mail must not stand behind it
update app.lead set unassigned_alerted_at = now(), status = 'lost', outcome_reason = 'Test' where email like 'lp_@example.test';
delete from app.notification_outbox where status = 'queued' and created_at >= current_setting('lp.began')::timestamptz;

-- 0113: a carrier-locked walk-in phone gets the locked price; a question about when the money comes is not answered with a price.
select test.suite('walk-in locked');
select test.mk_staff('sales', 'sales');
create temp table wl as select (app.door(test.id('staff:sales'), 'aal2', 'staff_do', 'sale_walk_in', jsonb_build_object('name', 'Lock Lane', 'email', 'lock.lane@example.test',
  'model', 'iphone-13', 'storage', '128GB', 'condition', 'good', 'carrier_locked', l)) ->> 'id')::uuid as id, l from (values (true), (false)) v(l);
select test.eq('the locked phone takes the locked price', (select unit_cents from app.sale_device where sale_id = (select id from wl where l)), (select p.price_cents from app.device_model m, app.price_for(m.id, '128GB', 'good', true) p where m.slug = 'iphone-13'));
select test.ok('the lock stays on the device', (select carrier_locked from app.sale_device where sale_id = (select id from wl where l)));
select test.eq('an unlocked phone takes the table price', (select unit_cents from app.sale_device where sale_id = (select id from wl where not l)), (select p.price_cents from app.device_model m, app.price_current(m.id, '128GB', 'good') p where m.slug = 'iphone-13'));
select test.ok('the locked price is lower', (select max(unit_cents) filter (where l) < max(unit_cents) filter (where not l) from wl join app.sale_device d on d.sale_id = wl.id));
create temp table wc as select q, app.chat_send(jsonb_build_object('visitor', 'wl-' || n, 'body', q)) j from (values (1, 'When do I get paid for my iPhone 13?'), (2, 'How much is my iPhone 13 worth and when do I get paid?'), (3, 'How much for an iPhone 13?')) v(n, q);
select test.eq('when the money comes is for the payment answer', (select j ->> 'needs_ai' from wc where q like 'When%'), 'true');
select test.ok('a question that also asks the price still gets it', (select bool_and(j ->> 'needs_ai' = 'false') from wc where q like 'How much%'));

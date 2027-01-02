-- 0186: the partner terms: approve, ask, remind, a To do, sign, a changed version, what is held and what is paid, the end with notice.
select test.suite('partner terms');
select test.mk_staff('pt_root', 'admin'); select test.mk_staff('pt_fin', 'finance'); select test.mk_staff('pt_sal', 'sales');
create function pg_temp.by(p_who text, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.q(p_who text, p_call text, p_name text, p jsonb) returns text language sql as $$ select format('select app.door(%L, ''aal2'', %L, %L, %L)', test.id('staff:' || p_who), p_call, p_name, p) $$;
create function pg_temp.pt(p_slug text) returns app.partner language sql as $$ select r from app.partner r where slug = 'pt-' || p_slug $$;
create function pg_temp.sent(p_code text, p_slug text) returns bigint language sql as $$ select count(*) from app.notification_outbox where code = p_code and to_address = 'pt-' || p_slug || '@people.example' $$;
create function pg_temp.page(p_slug text) returns jsonb language sql as $$ select app.partner_portal((pg_temp.pt(p_slug)).token) $$;
create function pg_temp.sign(p_slug text, p jsonb default '{}') returns jsonb language sql as $$
  select app.partner_act((pg_temp.pt(p_slug)).token, 'sign', jsonb_build_object('name', 'Lee Example', 'title', 'Owner', 'agree', true, 'sha256', pg_temp.page(p_slug) #>> '{terms,sha256}', 'consent', 'I agree to sign this document electronically.', 'ip_key', 'k', 'ua', 'test') || p) $$;
create function pg_temp.signq(p_slug text, p jsonb) returns text language sql as $$
  select format('select app.partner_act(%L, ''sign'', %L)', (pg_temp.pt(p_slug)).token, jsonb_build_object('name', 'Lee Example', 'title', 'Owner', 'agree', true, 'sha256', pg_temp.page(p_slug) #>> '{terms,sha256}', 'consent', 'I agree to sign this document electronically.') || p) $$;
create function pg_temp.earn(p_slug text, p_cents integer, p_at timestamptz default now()) returns void language plpgsql as $$
declare v uuid;
begin
  insert into app.sale (code, title, status, contact, offer_cents) values (app.sale_code(), 'iPhone 13', 'closed', '{"name":"Lee Example"}', 10000) returning id into v;
  insert into app.partner_earning (partner_id, sale_id, cents, earned_at) values ((pg_temp.pt(p_slug)).id, v, p_cents, p_at);
end $$;
create function pg_temp.todo(p_slug text) returns text language sql as $$ select string_agg(title || ' ' || url, '; ') from app.todo where source = 'partner_terms:' || (pg_temp.pt(p_slug)).id and done_at is null $$;
create function pg_temp.by_days(p_slug text, p_days integer) returns void language sql as $$ update app.partner set terms_asked_on = app.today_toronto() - p_days where slug = 'pt-' || p_slug; select app.partner_terms_tick() $$;
-- the partners of the tests above are not part of this
update app.partner set active = false where slug not like 'pt-%';

-- 1. no approved text: nobody is asked and nothing is held
insert into app.partner (name, slug, contact_email, commission_cents, created_at) values ('Old Shop', 'pt-old', 'pt-old@people.example', 1000, now() - interval '90 days'), ('No Mail Shop', 'pt-nomail', null, 1000, now() - interval '90 days');
select pg_temp.earn('old', 1000, now() - interval '20 days');
select test.ok('a draft asks nobody', (select terms_asked is null from app.partner where slug = 'pt-old') and pg_temp.page('old') ->> 'terms' is null and pg_temp.sent('partner_terms_to_sign', 'old') = 0);
select test.eq('and holds nothing', pg_temp.page('old') ->> 'held_cents', '0');

-- 2. an Admin edits and approves
select test.throws('a field we cannot fill is refused', pg_temp.q('pt_root', 'admin_do', 'legal_save', jsonb_build_object('code', 'partner_terms', 'title', 'Partner program terms', 'body_md', repeat('Words. ', 40) || '{{percent}}')), 'cannot fill in');
select test.throws('Finance cannot approve', pg_temp.q('pt_fin', 'admin_do', 'legal_approve', '{"code":"partner_terms","version":1}'), 'administrators');
select test.throws('a last day in the past is refused', pg_temp.q('pt_root', 'admin_do', 'legal_approve', jsonb_build_object('code', 'partner_terms', 'version', 1, 'sign_by', app.today_toronto())), 'after today');
select pg_temp.by('pt_root', 'admin_do', 'legal_approve', '{"code":"partner_terms","version":1}');
select test.eq('approved with a last day from the setting', (select sign_by - app.today_toronto() from app.legal_text where code = 'partner_terms' and version = 1), 14);
select test.eq('each partner is asked by email, once', pg_temp.sent('partner_terms_to_sign', 'old'), 1::bigint);
select app.partner_terms_tick();
select test.eq('and not again the next day', pg_temp.sent('partner_terms_to_sign', 'old'), 1::bigint);
select test.ok('the email names the day', (select vars ->> 'sign_by' <> '' and vars ->> 'again' = 'false' from app.notification_outbox where code = 'partner_terms_to_sign' and to_address = 'pt-old@people.example'));
select test.ok('the text has the name, the amount and the days', pg_temp.page('old') #>> '{terms,body}' like '%Old Shop%$10 when%7 days%14 days%' and pg_temp.page('old') #>> '{terms,body}' not like '%{{%');
select test.ok('a partner with no address becomes a To do at once, on their row', pg_temp.todo('nomail') like 'Send No Mail Shop the link%/admin/growth?on=' || (pg_temp.pt('nomail')).id);

-- 3. reminders after 3 and 7 days, then a To do
select pg_temp.by_days('old', 2); select test.eq('nothing after 2 days', pg_temp.sent('partner_terms_reminder', 'old'), 0::bigint);
select pg_temp.by_days('old', 3); select pg_temp.by_days('old', 4); select test.eq('one after 3', pg_temp.sent('partner_terms_reminder', 'old'), 1::bigint);
select pg_temp.by_days('old', 7); select pg_temp.by_days('old', 8); select test.ok('two after 7, no To do yet', pg_temp.sent('partner_terms_reminder', 'old') = 2 and pg_temp.todo('old') is null);
select pg_temp.by_days('old', 10); select pg_temp.by_days('old', 11); select test.ok('then one To do and no third reminder', pg_temp.todo('old') like 'Old Shop has not signed%' and pg_temp.sent('partner_terms_reminder', 'old') = 2);

-- a partner is paid by a statement (0184): Finance check it, an Admin approves it, then it is paid. Each on a month of its own here
update app.setting set value = '0' where key = 'partner_min_payout_cents';
create function pg_temp.pay(p_who text, p_ref text) returns void language plpgsql as $$
declare v uuid; v_partner uuid := (pg_temp.pt(p_who)).id;
begin
  insert into app.partner_statement (partner_id, month) values (v_partner, date_trunc('month', app.today_toronto())::date + make_interval(months => (select count(*) from app.partner_statement where partner_id = v_partner)::integer)) returning id into v;
  perform pg_temp.by('pt_fin', 'staff_do', 'partner_statement_check', jsonb_build_object('id', v));
  perform pg_temp.by('pt_root', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', v));
  perform pg_temp.by('pt_root', 'admin_do', 'partner_pay', jsonb_build_object('id', v_partner, 'reference', p_ref));
end $$;

-- 4. what is earned after the last day is held; what was earned before is paid
select test.eq('before the last day nothing is held', pg_temp.page('old') ->> 'held_cents', '0');
update app.legal_text set approved_at = now() - interval '12 days', sign_by = app.today_toronto() - 2 where code = 'partner_terms' and version = 1;
select pg_temp.earn('old', 500);
select test.eq('only the new amount is held', (select x ->> 'owed_cents' || ' ' || (x ->> 'held_cents') || ' ' || (x ->> 'held_why') from jsonb_array_elements(pg_temp.by('pt_root', 'admin_read', 'partners_list', '{}')) x where x ->> 'slug' = 'pt-old'), '1500 500 The partner has not signed the partner program terms, version 1.');
select test.eq('Finance sees why', (select x ->> 'pay_cents' || ' ' || (x ->> 'why') from jsonb_array_elements(pg_temp.by('pt_fin', 'staff_read', 'payout_partners', '{}')) x where x ->> 'name' = 'Old Shop'), '0 The partner has not signed the partner program terms, version 1.');
select test.throws('Sales do not read it', pg_temp.q('pt_sal', 'staff_read', 'payout_partners', '{}'), 'Finance and administrators');
select pg_temp.pay('old', 'PT-1');
select test.eq('the earlier amount is paid, the held one waits', pg_temp.page('old') ->> 'paid_cents' || ' ' || (pg_temp.page('old') ->> 'owed_cents'), '1000 500');
select test.throws('the held one is refused in plain words', pg_temp.q('pt_root', 'admin_do', 'partner_pay', jsonb_build_object('id', (pg_temp.pt('old')).id, 'reference', 'PT-2')), 'has not signed');

-- 5. signing
select test.throws('a first name only is refused', pg_temp.signq('old', '{"name":"Lee"}'), 'full legal name');
select test.throws('a role is needed', pg_temp.signq('old', '{"title":""}'), 'role');
select test.throws('the box is needed', pg_temp.signq('old', '{"agree":false}'), 'Tick the box');
select test.throws('only the text that was shown', pg_temp.signq('old', '{"sha256":"0"}'), 'terms changed');
select test.throws('a wrong link finds nothing', $$select app.partner_act('0123456789abcdef0123456789abcdef', 'sign', '{}')$$, 'not found');
select pg_temp.sign('old');
select test.ok('signed: the To do is closed, the copy is mailed, nothing is held', pg_temp.todo('old') is null and pg_temp.sent('partner_terms_signed', 'old') = 1 and pg_temp.page('old') ->> 'held_cents' = '0' and (pg_temp.page('old') #>> '{terms,wait}') = 'false');
select test.ok('the copy has the text, who signed and its fingerprint', (select c ->> 'name' = 'Lee Example' and c ->> 'role' = 'Owner' and c ->> 'sha256' = encode(sha256(convert_to(c ->> 'body', 'UTF8')), 'hex') from (select app.partner_terms_copy((pg_temp.pt('old')).token) c) x));
select test.throws('once only', pg_temp.signq('old', '{"sha256":"x"}'), 'already signed');
select test.throws('a signature is never changed', $$update app.partner_signature set signer_name = 'Somebody Else' where version = 1$$, 'cannot be changed');
select test.throws('or deleted', $$delete from app.partner_signature where version = 1$$, 'cannot be changed');
select pg_temp.pay('old', 'PT-2');
select test.eq('then the rest is paid', pg_temp.page('old') ->> 'paid_cents', '1500');

-- 6. a partner who joins later signs first
select pg_temp.by('pt_root', 'admin_do', 'partner_save', '{"name":"New Shop","slug":"pt-new","contact_email":"pt-new@people.example","commission_cents":1000}');
select test.ok('a new partner is asked at once, with no day', pg_temp.sent('partner_terms_to_sign', 'new') = 1 and (select vars ->> 'sign_by' = '' from app.notification_outbox where code = 'partner_terms_to_sign' and to_address = 'pt-new@people.example'));
select pg_temp.earn('new', 700);
select test.eq('and is held from the start', pg_temp.page('new') ->> 'held_cents', '700');
select pg_temp.by('pt_root', 'admin_do', 'partner_save', '{"name":"New Shop","slug":"pt-new","contact_email":"pt-new2@people.example","commission_cents":1000}');
select test.eq('a new address is asked again', pg_temp.sent('partner_terms_to_sign', 'new2'), 1::bigint);
select pg_temp.sign('new');

-- 7. a changed version: the link keeps working, earlier money is paid, a new day to sign by
select pg_temp.by('pt_root', 'admin_do', 'legal_save', jsonb_build_object('code', 'partner_terms', 'title', 'Partner program terms', 'body_md', 'Changed. ' || (select body_md from app.legal_text where code = 'partner_terms' and version = 1)));
select test.eq('a new draft changes nothing', pg_temp.page('old') #>> '{terms,wait}', 'false');
select pg_temp.by('pt_root', 'admin_do', 'legal_approve', jsonb_build_object('code', 'partner_terms', 'version', 2, 'sign_by', app.today_toronto() + 20));
select test.ok('everybody signs again', pg_temp.page('old') #>> '{terms,wait}' = 'true' and (select vars ->> 'again' = 'true' from app.notification_outbox where code = 'partner_terms_to_sign' and to_address = 'pt-old@people.example' and vars ->> 'terms_version' = '2'));
select pg_temp.earn('old', 300);
select test.eq('until the day nothing is held', pg_temp.page('old') ->> 'held_cents', '0');
-- version 2 is replaced before its day: only the day of version 3 counts
update app.legal_text set approved_at = now() - interval '30 days', sign_by = app.today_toronto() - 1 where code = 'partner_terms' and version = 2;
select test.eq('after the day it is', (pg_temp.pt('old')).id is not null and app.partner_held_from(pg_temp.pt('old')) = app.today_toronto()::timestamp at time zone 'America/Toronto', true);
select pg_temp.by('pt_root', 'admin_do', 'legal_save', jsonb_build_object('code', 'partner_terms', 'title', 'Partner program terms', 'body_md', 'Changed twice. ' || (select body_md from app.legal_text where code = 'partner_terms' and version = 1)));
update app.legal_text set sign_by = app.today_toronto() + 1 where code = 'partner_terms' and version = 2;
select pg_temp.by('pt_root', 'admin_do', 'legal_approve', jsonb_build_object('code', 'partner_terms', 'version', 3, 'sign_by', app.today_toronto() + 20));
select test.eq('a version that was replaced in time never counts', (app.partner_held_from(pg_temp.pt('old')) at time zone 'America/Toronto')::date - app.today_toronto(), 21);
select test.throws('an older draft cannot be approved over it', pg_temp.q('pt_root', 'admin_do', 'legal_approve', '{"code":"partner_terms","version":1}'), 'newer version');

-- 8. the end, with notice
select app.partner_act((pg_temp.pt('old')).token, 'end', '{}');
select test.ok('the partner ends it: 14 days, we are told, they get an email', (pg_temp.pt('old')).ends_on = app.today_toronto() + 14 and (pg_temp.pt('old')).active and pg_temp.sent('partner_ending', 'old') = 1
  and exists (select 1 from app.alert where staff_id = test.id('staff:pt_root') and code = 'staff_partner_ending' and url = '/admin/growth?on=' || (pg_temp.pt('old')).id));
select test.throws('twice is refused', format('select app.partner_act(%L, ''end'', ''{}'')', (pg_temp.pt('old')).token), 'already ends');
select test.ok('who leaves stays under the version they signed', (pg_temp.page('old') #>> '{terms,wait}') = 'false' and pg_temp.page('old') ->> 'held_cents' = '0');
update app.partner set ends_on = app.today_toronto() where slug = 'pt-old'; select app.partner_terms_tick();
select test.ok('the last day still counts', (pg_temp.pt('old')).active);
insert into app.lead (id, kind, form, email, name, status, partner_id) select test.id('pt:lead:' || k), 'sell', 'estimator', 'pt-lead@people.example', 'Lee Example', 'won', (pg_temp.pt('old')).id from unnest(array['last', 'after']) k;
insert into app.sale (id, code, lead_id, title, status, contact, offer_cents) select test.id('pt:' || k), app.sale_code(), test.id('pt:lead:' || k), 'iPhone 13', 'final_offer_accepted', '{"name":"Lee Example"}', 10000 from unnest(array['last', 'after']) k;
update app.sale set status = 'paid_out', paid_at = now() where id = test.id('pt:last');
update app.partner set ends_on = app.today_toronto() - 1 where slug = 'pt-old';
update app.sale set status = 'paid_out', paid_at = now() where id = test.id('pt:after');
select test.ok('a sale paid on the last day earns, one after it does not', exists (select 1 from app.partner_earning where sale_id = test.id('pt:last')) and not exists (select 1 from app.partner_earning where sale_id = test.id('pt:after')) and not (pg_temp.pt('old')).active);
select pg_temp.pay('old', 'PT-3');
select test.eq('what was earned before is still paid', pg_temp.page('old') ->> 'owed_cents', '0');
select pg_temp.by('pt_root', 'admin_do', 'partner_save', '{"name":"Old Shop","slug":"pt-old","contact_email":"pt-old@people.example"}');
select test.ok('saving the partner does not start it again', not (pg_temp.pt('old')).active);
select pg_temp.by('pt_root', 'admin_do', 'partner_keep', jsonb_build_object('id', (pg_temp.pt('old')).id));
select test.ok('an Admin can, and then the new terms wait again', (pg_temp.pt('old')).active and (pg_temp.pt('old')).ends_on is null and (pg_temp.page('old') #>> '{terms,wait}') = 'true' and pg_temp.sent('partner_ending', 'old') = 2);
select pg_temp.by('pt_root', 'admin_do', 'partner_end', jsonb_build_object('id', (pg_temp.pt('old')).id));
select test.throws('Finance cannot end a partnership', pg_temp.q('pt_fin', 'admin_do', 'partner_end', jsonb_build_object('id', (pg_temp.pt('old')).id)), 'administrators');
select test.ok('the page shows no seller', pg_temp.page('old')::text not like '%pt-lead@%');

-- the text is a draft again for what runs after this file, and nothing is left to send
set session_replication_role = replica;
delete from app.partner_signature; delete from app.legal_text where code = 'partner_terms' and version > 1;
update app.legal_text set status = 'draft', approved_at = null, approved_by = null, sign_by = null where code = 'partner_terms';
update app.partner set terms_asked = null, terms_asked_on = null, terms_step = 0;
set session_replication_role = origin;
update app.todo set done_at = now() where source like 'partner_terms:%' and done_at is null;
update app.notification_outbox set status = 'suppressed' where status = 'queued' and to_address like '%@people.example';
update app.setting set value = '2500' where key = 'partner_min_payout_cents';

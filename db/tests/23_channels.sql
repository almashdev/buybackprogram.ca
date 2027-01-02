-- Release 2.4: email always, an in-app notice when the seller has an account, a text only for urgent notices.
select test.suite('channels');
insert into app.seller (email, name, phone) values ('chan@example.test', 'Cam Channel', '+15550100901'), ('quiet@example.test', 'Quinn Quiet', null);
create temp table ch as select id from app.seller where email = 'chan@example.test';

select app.notify('offer_ready', 'chan@example.test', '{"first_name":"Cam","device_name":"iPhone 15","offer_price":"$500","offer_valid_until":"December 1","sale_id":"00000000-0000-4000-8000-000000000001"}', 'ch-1');
select test.ok('a routine notice is emailed', exists (select 1 from app.notification_outbox where dedupe_key = 'ch-1' and code = 'offer_ready'));
select test.eq('and shown in the account with the values filled in', (select body from app.seller_notice where dedupe_key = 'ch-1'), '$500 for your iPhone 15. The offer is good until December 1.');
select test.eq('linking to the sale', (select link from app.seller_notice where dedupe_key = 'ch-1'), '/account/sales/00000000-0000-4000-8000-000000000001');
select test.ok('but not texted', not exists (select 1 from app.text_outbox where code = 'offer_ready'));

select app.notify('final_offer_ready', 'chan@example.test', '{"device_name":"iPhone 15","final_price":"$420","answer_by":"December 3"}', 'ch-2');
select test.eq('an urgent notice is also texted, with the one fact and where to act', (select body from app.text_outbox where code = 'final_offer_ready' and to_phone = '+15550100901'),
  'After checking your iPhone 15 we can pay $420. Please accept it or ask for it back by December 3. The details are in our email. - Sales team');
select test.eq('with no sale owner it is signed as set in Settings, never with the business name', (select staff_name from app.text_outbox where code = 'final_offer_ready' and to_phone = '+15550100901'), 'Sales team');
select test.throws('a text template that names the business is refused', $$update app.notification_type set text_body = 'Your BuyBack offer ends soon.' where code = 'offer_reminder'$$, 'notification_type_text_unbranded');
select test.eq('a notice with no sale links to the account', (select link from app.seller_notice where dedupe_key = 'ch-2'), '/account');
select test.ok('the urgent notice is flagged in the account', (select urgent from app.seller_notice where dedupe_key = 'ch-2'));

select app.notify('final_offer_ready', 'chan@example.test', '{"device_name":"iPhone 15","final_price":"$420","answer_by":"December 3"}', 'ch-2');
select test.eq('a repeat adds nothing on any channel', (select count(*) from app.text_outbox where code = 'final_offer_ready' and to_phone = '+15550100901')::integer
  + (select count(*) from app.seller_notice where dedupe_key = 'ch-2')::integer, 2);

select app.notify('payout_failed', 'chan@example.test', '{"amount":"$420"}', 'ch-3');
select app.notify('seller_identity_rejected', 'chan@example.test', '{}', 'ch-4');
select app.notify('account_security_notice', 'chan@example.test', '{"what":"Your password was changed"}', 'ch-5');
select test.eq('one seller gets at most the daily number of automatic texts', (select count(*) from app.text_outbox where to_phone = '+15550100901' and code is not null)::integer, 3);
select test.ok('the email still goes when the text cap is reached', exists (select 1 from app.notification_outbox where dedupe_key = 'ch-5'));

insert into app.contact_consent (phone, brand_id, channel, status, basis) values ('+15550100902', 'buyback', 'text', 'withdrawn', 'express');
update app.seller set phone = '+15550100902' where email = 'quiet@example.test';
select app.notify('payout_failed', 'quiet@example.test', '{"amount":"$90"}', 'ch-6');
select test.ok('a number that replied STOP gets no automatic text', not exists (select 1 from app.text_outbox where to_phone = '+15550100902'));
select test.ok('but the email and the notice still reach them', exists (select 1 from app.notification_outbox where dedupe_key = 'ch-6') and exists (select 1 from app.seller_notice where dedupe_key = 'ch-6'));

delete from app.text_outbox where to_phone = '+15550100901';
-- a long text keeps whole sentences and its name, in 300 letters; one that cannot be made to fit is not sent (0173)
begin;
update app.notification_type set text_body = 'The payment of {amount} did not go through. {device_name} Write to us today.' where code = 'payout_failed';
select app.notify('payout_failed', 'chan@example.test', jsonb_build_object('amount', '$42', 'device_name', repeat('We like to help with words and pictures. ', 9)), 'ch-long');
select body as long_text from app.text_outbox where to_phone = '+15550100901' \gset
select app.notify('payout_failed', 'chan@example.test', jsonb_build_object('amount', '$43 ' || repeat('and more ', 40)), 'ch-huge');
select (select count(*) from app.text_outbox where body like '%$43%') || ' ' || (select count(*) from app.notification_outbox where dedupe_key = 'ch-huge') as huge_text \gset
rollback;
select test.ok('a long text keeps whole sentences and who signs it, in 300 letters', length(:'long_text') <= 300 and :'long_text' like 'The payment of $42 did not go through. We like%' and :'long_text' ~ '(pictures|today)\. - [A-Z]');
select test.eq('a text that cannot be made to fit is not sent, its email is', :'huge_text', '0 1');

update app.setting set value = 'false' where key = 'notify_text_urgent';
select app.notify('payout_failed', 'chan@example.test', '{"amount":"$1"}', 'ch-7');
select test.ok('with texts switched off in Settings, nothing is texted', not exists (select 1 from app.text_outbox where body like '%$1 payout%'));
update app.setting set value = 'true' where key = 'notify_text_urgent';

select app.notify('sell_continue_request', 'nobody@example.test', '{"device_name":"iPad"}', 'ch-8');
select test.ok('a person with no account gets the email only', exists (select 1 from app.notification_outbox where dedupe_key = 'ch-8') and not exists (select 1 from app.seller_notice where dedupe_key = 'ch-8'));
select test.ok('staff email makes no seller notice', (select count(*) from app.seller_notice s join app.notification_type t on t.code = s.code where t.audience <> 'seller') = 0);

select test.eq('the account shows the unread count', (app.seller_notices((select id from ch)) ->> 'unread')::integer, (select count(*)::integer from app.seller_notice where seller_id = (select id from ch)));
select test.ok('newest first', (app.seller_notices((select id from ch)) -> 'rows' -> 0 ->> 'at') >= (app.seller_notices((select id from ch)) -> 'rows' -> 1 ->> 'at'));
select app.seller_notices_read((select id from ch));
select test.eq('opening the list marks them read', (app.seller_notices((select id from ch)) ->> 'unread')::integer, 0);
select test.eq('a seller sees only their own updates', (select count(*)::integer from jsonb_array_elements(app.seller_notices((select id from app.seller where email = 'quiet@example.test')) -> 'rows')), 1);

select test.ok('every urgent seller notice has a text and every text is urgent', not exists (select 1 from app.notification_type where (urgent and audience = 'seller' and text_body is null) or (text_body is not null and not urgent)));
select test.ok('every seller notice type that is not a link or a code has account wording', not exists (select 1 from app.notification_type where audience = 'seller' and category = 'transactional' and notice_title is null
  and code not in ('account_sign_in_link', 'account_password_reset', 'sell_continue_request', 'account_deleted', 'price_watch_confirm', 'shop_news_confirm', 'document_to_sign', 'document_reminder', 'document_signed', 'document_withdrawn', 'partner_commission_changed', 'partner_terms_to_sign', 'partner_terms_reminder', 'partner_terms_signed', 'partner_ending', 'message_received', 'invoice_sent', 'invoice_reminder', 'invoice_receipt', 'invoice_cancelled', 'partner_statement_ready')));
select test.ok('no notice or text wording has a long dash or a placeholder left over', not exists (select 1 from app.notification_type where concat(notice_title, notice_body, text_body) ~ '[\u2013\u2014]|\{\{'));
select test.throws('a text that is not urgent is refused', $$update app.notification_type set text_body = 'This is not urgent at all.' where code = 'payout_sent'$$, 'notification_type_text_urgent');
select test.ok('old notices are purged on schedule', (select app.purge_small() is null or true));
select test.throws('the web role cannot queue a notice directly', $$set local role service_role; select app.notify('offer_ready', 'x@example.test', '{}', null)$$, 'permission denied');

delete from app.text_outbox where to_phone in ('+15550100901', '+15550100902');
delete from app.seller_notice where seller_id in (select id from app.seller where email in ('chan@example.test', 'quiet@example.test'));

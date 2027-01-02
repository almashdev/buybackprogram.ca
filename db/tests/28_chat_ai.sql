-- Release 3 (from the staged chat tests): table-price answers in chat, the hand-off to a person, the AI allowance.
select test.suite('chat and AI');
create function pg_temp.door(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_call, p_name, p) $$;
update app.device_price set set_on = current_date, active = true where true;
-- chat
create temp table ch1 as select app.chat_send('{"visitor":"chat-visitor-1","body":"How much is an iPhone 13 128GB in good condition worth?"}') j;
select test.eq('a price question with model, storage and condition gets the table price', (select (j #>> '{answer,price_cents}')::integer from ch1),
  (select dp.price_cents from app.device_price dp join app.device_model m on m.id = dp.model_id where m.slug = 'iphone-13' and dp.storage = '128GB' and dp.condition = 'good'));
select test.ok('the answer names that price and no other number is made up', (select j #>> '{answer,text}' like '%' || app.money((j #>> '{answer,price_cents}')::integer) || '%' and (j ->> 'needs_ai')::boolean = false from ch1));
-- asked again: the same price is not said twice in a row (0173)
select app.chat_send(jsonb_build_object('token', j ->> 'token', 'body', 'How much is an iPhone 13 128GB in good condition worth?')) ->> 'needs_ai' as again from ch1 \gset
select test.eq('the same price question again goes to the next step', :'again' || ' ' || (select count(*) from app.chat_message where chat_id = (select id from app.chat where token = (select j ->> 'token' from ch1)) and source = 'price_table'), 'true 1');
select test.ok('another price is still answered at once', (select not (app.chat_send(jsonb_build_object('token', j ->> 'token', 'body', 'How much is an iPhone 14 Pro Max?')) ->> 'needs_ai')::boolean from ch1));
select test.eq('a model alone gets the range of its current prices', (select app.chat_price_answer('what do you pay for an iphone 14 pro max') ->> 'kind'), 'range');
select test.eq('the longest model name wins', (select app.chat_price_answer('selling my iPhone 14 Pro Max 256gb') ->> 'model'), 'iphone-14-pro-max');
update app.device_price set active = false where model_id = (select id from app.device_model where slug = 'iphone-12');
create temp table ch2 as select app.chat_send('{"visitor":"chat-visitor-2","body":"What is my iPhone 12 worth?"}') j;
select test.ok('a model with no current price is ask us, and goes to a person', (select j #>> '{answer,kind}' = 'ask_us' from ch2) and (select status = 'waiting' from app.chat where token = (select j ->> 'token' from ch2))
  and exists (select 1 from app.notification_outbox where code = 'staff_chat_waiting') and exists (select 1 from app.todo where source like 'sale_chat:%' and done_at is null));
update app.device_price set active = true where true;
create temp table ch3 as select app.chat_send('{"visitor":"chat-visitor-3","body":"Do you take devices with a cracked back?"}') j;
select test.ok('a question outside the price table is given to the server with the FAQ only', (select (j ->> 'needs_ai')::boolean and jsonb_array_length(j -> 'faq') >= 3 and not (j ? 'answer') from ch3));
select app.chat_bot_say((select j ->> 'token' from ch3), 'We would pay you $900 for it.', 'ai');
select test.ok('words from the model that carry a price are dropped and a person takes over', not exists (select 1 from app.chat_message where body like '%$900%') and (select status = 'waiting' from app.chat where token = (select j ->> 'token' from ch3)));
select app.chat_send(jsonb_build_object('token', (select j ->> 'token' from ch3), 'visitor', 'chat-visitor-3', 'body', 'you can reach me at chatty@example.test'));
select test.ok('an email address left in a waiting chat makes a lead for Sales', exists (select 1 from app.lead where kind = 'chat' and email = 'chatty@example.test'));
select pg_temp.door('sales', 'staff_do', 'chat_reply', jsonb_build_object('id', (select id from app.chat where token = (select j ->> 'token' from ch3)), 'body', 'Yes, we buy them at the broken price.'));
select test.ok('a staff reply reaches the visitor under a first name and closes the to-do', (select app.chat_view(j ->> 'token') -> 'messages' -> -1 ->> 'sender' = 'staff' from ch3) and not exists (select 1 from app.todo where source = 'sale_chat:' || (select id from app.chat where token = (select j ->> 'token' from ch3)) and done_at is null));
select pg_temp.door('sales', 'staff_do', 'chat_close', jsonb_build_object('id', (select id from app.chat where token = (select j ->> 'token' from ch3))));
select test.ok('closing sends the transcript to the address left', exists (select 1 from app.notification_outbox where code = 'chat_transcript' and to_address = 'chatty@example.test'));
-- the AI allowance
select test.ok('inside the allowance the model may be called', (app.ai_budget_take('chat') ->> 'ok')::boolean);
select app.ai_usage_add('chat', 1000, 200, 200 * 1000000);
select test.ok('at the daily allowance the feature is paused', (app.ai_budget_take('chat') ->> 'paused')::boolean and (pg_temp.door('admin', 'admin_read', 'ai_usage') #>> '{today,0,paused}')::boolean);
select test.ok('another feature has its own allowance', (app.ai_budget_take('other') ->> 'ok')::boolean);
select test.eq('refusals are counted', (select refused from app.ai_usage where feature = 'chat' and day = app.today_toronto()), 1);

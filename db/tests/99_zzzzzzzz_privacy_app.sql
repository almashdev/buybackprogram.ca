-- 0191 REQ-120: the new privacy version names both AI services and the app's data, and waits for an Admin.
select test.suite('privacy: the app and the chat');
select test.ok('the newest privacy text names Cloudflare and Anthropic for chat, and the ID photo, bank details, alerts and error reports',
  (select body_md like '%Cloudflare and Anthropic%' and body_md like '%## Photo of your ID%' and body_md like '%## Bank details%' and body_md like '%## Alerts on your phone%' and body_md like '%## App error reports%'
   from app.legal_text where code = 'privacy' order by version desc limit 1));

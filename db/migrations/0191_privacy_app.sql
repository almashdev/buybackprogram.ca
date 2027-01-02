-- 0191 REQ-120: the privacy policy says who reads chat text, and what the ID photo, bank details, alerts and app error reports are.
-- A new version that waits for an Admin's approval in Settings, like every legal text.
insert into app.legal_text (code, version, title, body_md)
select code, version + 1, title, replace(body_md, $o$## Your choices$o$, $n$## Chat answered with help from AI

What you write in our chat may be read by AI services that Cloudflare and Anthropic run for us, so an answer can be written. Our team reads the chat too. Our app asks you before your first words are sent.

## Photo of your ID

Before we pay you, we ask for a photo of your ID, because the law on second-hand goods asks us to confirm who we buy from. Only our staff who check IDs and our Admins can open it. We delete the photo 30 days after we check it.

## Bank details

If you choose direct deposit, we keep the name on the account and the institution, transit and account numbers. The account number is stored encrypted. We use them to pay you. When we pay through our payment provider, Airwallex, it receives them to send the money.

## Alerts on your phone

If you turn alerts on in our app, we keep the code your phone gives us for them, with the kind of phone, and send the alerts through Google's Firebase service. When you turn alerts off or sign out, we remove the code.

## App error reports

If something fails in our app, it sends us the error, the screen it was on, the app version and whether the phone is an iPhone or an Android. Email addresses and long numbers are masked first.

## Your choices$n$)
  from app.legal_text where code = 'privacy' and version = (select max(version) from app.legal_text where code = 'privacy');
do $$ begin
  if (select body_md from app.legal_text where code = 'privacy' order by version desc limit 1) not like '%## Chat answered with help from AI%' then raise exception 'the privacy text has no part on the chat'; end if;
end $$;

update app.schema_marker set version = 191, applied_at = now();

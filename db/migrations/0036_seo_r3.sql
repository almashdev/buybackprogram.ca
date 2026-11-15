-- BuyBack 0036 (release 3, part 3): search pages. How-to guides (BB8: hand-written, one per task, each linked to the
-- models it applies to), comparison pages (BB7: selling to us against a trade-in or a private sale, for each model with
-- a current price; our own figures only, the other way is named as people search it, never a company), and site search.
-- From the staged release 3 SQL (guides and site search, CarmaCars 0561_site_search); the comparison pages are new.
-- Every page stays behind the quality gate and is in the sitemap only with a current price.

insert into app.setting (key, value, label, grp, is_public) values
  ('seo_index_guides', 'true', 'Index the how-to guides', 'search', false),
  ('seo_index_compare', 'true', 'Index the comparison pages (selling to us against a trade-in or a private sale)', 'search', false);

-- ---------------------------------------------------------------- how-to guides (hand-written; one per task)
create table app.howto (
  slug       text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  title      text not null check (length(title) between 20 and 60),
  summary    text not null check (length(summary) between 70 and 160),
  family     text not null check (family in ('iphone', 'ipad', 'mac', 'android', 'any')),
  minutes    integer not null check (minutes between 1 and 120),
  body_md    text not null check (length(body_md) >= 400),
  sort       integer not null default 0,
  published  boolean not null default true,
  updated_on date not null default current_date
);
alter table app.howto enable row level security;
revoke all on app.howto from public, anon, authenticated;
insert into app.howto (slug, title, summary, family, minutes, sort, body_md) values
  ('back-up-iphone-before-selling', 'How to back up your iPhone before selling it', 'Back up your iPhone to iCloud or to a computer before you sell it, check that the backup finished, and keep your photos, messages and apps.', 'iphone', 15, 1, $md$## Before you start

You need your Apple Account password, Wi-Fi, and enough iCloud storage for the backup (or a Mac or a Windows computer and a cable). Plug the phone in: a first backup can take a while.

## Back up to iCloud

1. Open **Settings** and tap your name at the top.
2. Tap **iCloud**, then **iCloud Backup**.
3. Tap **Back Up Now** and stay on Wi-Fi until it ends.
4. Check the line under the button. It shows the date and time of the last successful backup. It should say today.

If iCloud says there is not enough storage, Apple gives extra temporary storage when you are moving to a new iPhone: in **Settings**, **General**, **Transfer or Reset iPhone**, tap **Get Started** under "Prepare for New iPhone".

## Back up to a computer

1. Connect the iPhone to the computer with its cable and unlock it. Tap **Trust** on the phone if it asks.
2. On a Mac, open **Finder** and click the iPhone in the side bar. On Windows, open the **Apple Devices** app (or iTunes on older versions).
3. Choose **Back up all of the data on your iPhone to this Mac** (or "This Computer").
4. Tick **Encrypt local backup** and set a password you will remember. An encrypted backup also keeps saved passwords, Health data and Wi-Fi settings.
5. Click **Back Up Now** and wait until the date under "Last backup" changes.

## Check these too

- **Photos.** If iCloud Photos is on (**Settings**, your name, **iCloud**, **Photos**), wait until the Photos app says it is up to date at the bottom of the Library tab.
- **Authenticator apps and banking apps.** Move these to your new phone before you erase the old one. Many of them do not restore from a backup.
- **WhatsApp.** Back up chats inside WhatsApp: **Settings**, **Chats**, **Chat Backup**.
- **Apple Watch.** Unpair the watch from the iPhone. Unpairing makes a backup of the watch by itself.

## Next

Once the backup is done, sign out of your Apple Account and erase the phone. Our other guides show each step.
$md$),
  ('sign-out-of-icloud-and-turn-off-find-my', 'Sign out of iCloud and turn off Find My iPhone', 'Sign out of your Apple Account and switch off Find My before you sell an iPhone or iPad, so Activation Lock is removed and the buyer can use it.', 'iphone', 5, 2, $md$## Why this matters

While Find My is on, the device is tied to your Apple Account by Activation Lock. Nobody else can set it up, and we cannot buy it. Signing out removes the lock. Erasing the device from Settings also removes it, as long as you enter your Apple Account password when asked.

## On the iPhone or iPad

1. Open **Settings** and tap your name at the top.
2. Scroll to the bottom and tap **Sign Out**.
3. Enter your Apple Account password and tap **Turn Off**. This switches off Find My and removes Activation Lock.
4. Choose whether to keep a copy of some data on the device (you are about to erase it, so this does not matter), then tap **Sign Out** again.

To switch off Find My on its own instead: **Settings**, your name, **Find My**, **Find My iPhone**, turn it off and enter your password.

## If you no longer have the device

1. Go to **icloud.com/find** on any browser and sign in.
2. Choose the device under **All Devices**.
3. Click **Erase This Device**, then, once it is erased, click **Remove from Account**. The second step is the one that removes Activation Lock.

## If you forgot your password

Reset it at **iforgot.apple.com**, or on another trusted Apple device in **Settings**, your name, **Sign-In and Security**, **Change Password**. Then come back to the steps above.

## Check that it worked

After you erase the device it restarts to the "Hello" screen. If it asks for an Apple Account under "iPhone Locked to Owner", the lock is still on: sign in with your account once, then sign out again as above.
$md$),
  ('factory-reset-iphone-or-ipad', 'How to erase an iPhone or iPad before selling it', 'Erase all content and settings on an iPhone or iPad the right way before you sell it, so your data is gone and Activation Lock is off.', 'iphone', 10, 3, $md$## Before you erase

- Back up first. Erasing cannot be undone.
- Unpair your Apple Watch if you have one.
- If the phone has an eSIM and you are keeping your number, move it to your new phone first, or ask your carrier.

## Erase from Settings

1. Open **Settings**, then **General**.
2. Tap **Transfer or Reset iPhone** (or iPad) at the bottom.
3. Tap **Erase All Content and Settings**.
4. Tap **Continue**. Enter your passcode, then your Apple Account password. The password step switches off Find My and Activation Lock.
5. If you are asked about an eSIM, choose to erase it only if you have already moved your plan.
6. Tap **Erase**. The device restarts and shows the "Hello" screen after a few minutes.

## If the screen does not work

Connect the device to a Mac or a Windows computer, open Finder (or the Apple Devices app), select the device and click **Restore iPhone**. You still need to remove the device from your Apple Account: go to **icloud.com/find**, choose the device and click **Remove from Account**.

## After it restarts

Leave it on the "Hello" screen. Do not set it up again. Take out the physical SIM card if there is one, and pack the device for shipping.
$md$),
  ('find-imei-number', 'How to find the IMEI number of your phone', 'Find the IMEI of an iPhone or Android phone in seconds: by dialling a code, in Settings, on the SIM tray or on the box. Useful before selling.', 'any', 2, 4, $md$## What the IMEI is

The IMEI is a 15-digit number that identifies one phone on mobile networks. We record it when we inspect a phone, and it is checked against the lists of lost, stolen and financed devices. Tablets with mobile data have one too. A Wi-Fi only tablet or a laptop has a serial number instead.

## The fastest way

Open the phone app and dial `*#06#`. The IMEI appears on screen. A phone with two SIMs shows two numbers. Either one identifies the phone.

## In Settings

- **iPhone and iPad:** **Settings**, **General**, **About**, then scroll to **IMEI**. Touch and hold the number to copy it.
- **Samsung Galaxy:** **Settings**, **About phone**.
- **Google Pixel and most Android phones:** **Settings**, **About phone**, **IMEI**.

## Without turning the phone on

- **On the SIM tray.** Many iPhones (iPhone 6s to iPhone 13, and later models sold with a SIM tray) have the IMEI engraved on the tray.
- **On the back.** Some older iPhones and many Android phones print it on the back in small type.
- **On the box.** Look for the barcode label. The IMEI is printed beside it.
- **In your account.** Sign in at **account.apple.com** (Devices) or **google.com/android/find** to see the devices on your account with their numbers.

## Keep it private

Share your IMEI with a buyer or your carrier only. Do not post it in public: it can be copied by fraudsters.
$md$),
  ('reset-android-phone-before-selling', 'How to reset an Android phone before selling it', 'Remove your Google account, then factory reset a Samsung Galaxy, Google Pixel or other Android phone so the buyer is not blocked by a lock.', 'android', 10, 5, $md$## Why the order matters

Android has Factory Reset Protection. If you reset a phone while your Google account is still on it, the phone asks for that account after the reset and nobody else can use it. So: back up, remove your accounts, then reset.

## 1. Back up

Open **Settings**, **Google**, **Backup** (on some phones: **Settings**, **System**, **Backup**) and tap **Back up now**. Photos back up in the Google Photos app: tap your picture at the top right and check that it says the backup is complete.

## 2. Remove your accounts

1. Open **Settings**, then **Passwords and accounts** (on Samsung: **Accounts and backup**, **Manage accounts**).
2. Tap your Google account, then **Remove account**. Do this for every Google account on the phone.
3. On a Samsung phone, also remove your Samsung account in the same list.

## 3. Remove the screen lock

Open **Settings**, **Security** (or **Lock screen**), **Screen lock**, and choose **None**. This is optional but it avoids a question after the reset.

## 4. Factory reset

- **Google Pixel:** **Settings**, **System**, **Reset options**, **Erase all data (factory reset)**.
- **Samsung Galaxy:** **Settings**, **General management**, **Reset**, **Factory data reset**.
- **Other phones:** search Settings for "reset".

Confirm, and wait for the phone to restart to its welcome screen.

## 5. Finish

Take out the SIM card and any memory card. Leave the phone on the welcome screen and pack it.
$md$),
  ('check-activation-lock', 'How to check if Activation Lock is on', 'Check whether an iPhone, iPad or Mac still has Activation Lock on before you sell or buy it, and what to do when the lock is still there.', 'any', 3, 6, $md$## What Activation Lock does

Activation Lock ties an Apple device to the Apple Account that had Find My switched on. It stays on through an erase. A locked device cannot be set up by anyone else, so it cannot be sold or bought.

## Check on a device you can open

- **iPhone or iPad:** open **Settings** and tap your name, then **Find My**. If **Find My iPhone** is on, Activation Lock is on.
- **Mac:** open the Apple menu, hold the Option key and choose **System Information**. Under **Hardware**, look at **Activation Lock Status**.

## Check on an erased device

Turn it on and go through the first screens. If you see **iPhone Locked to Owner** (or "Activation Lock"), the lock is on. If the device lets you reach the home screen, or asks you to create a passcode, it is clear.

## Turn it off

- **On the device:** **Settings**, your name, **Sign Out**, and enter the Apple Account password.
- **From anywhere:** sign in at **icloud.com/find**, choose the device, click **Erase This Device**, then **Remove from Account**.
- **On a Mac:** **System Settings**, your name, **iCloud**, turn off **Find My Mac**, then sign out.

## If it is not your account

Only the owner of the Apple Account, or Apple with the original proof of purchase, can remove the lock. Ask the previous owner to remove the device from their account at **icloud.com/find**. No service can do it for you honestly.

## Android phones

The Android equivalent is Factory Reset Protection. Remove your Google account in Settings before you reset the phone. Our guide on resetting an Android phone shows the steps.
$md$);
create function app.howto_public(p_slug text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_slug is null then (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'title', title, 'summary', summary, 'family', family, 'minutes', minutes, 'updated_on', updated_on) order by sort, title), '[]'::jsonb) from app.howto where published)
    else (select jsonb_build_object('slug', g.slug, 'title', g.title, 'summary', g.summary, 'family', g.family, 'minutes', g.minutes, 'body_md', g.body_md, 'updated_on', g.updated_on, 'index', app.setting_bool('seo_index_guides', true),
      'others', (select coalesce(jsonb_agg(jsonb_build_object('slug', o.slug, 'title', o.title) order by o.sort), '[]'::jsonb) from app.howto o where o.published and o.slug <> g.slug),
      'models', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name)), '[]'::jsonb) from (select m.slug, m.name from app.device_model m where m.active and (g.family = 'any' or (g.family = 'iphone' and m.type_id = 'iphone') or (g.family = 'ipad' and m.type_id = 'ipad') or (g.family = 'mac' and m.type_id = 'macbook')
          or (g.family = 'android' and m.type_id not in ('iphone', 'ipad', 'macbook'))) and exists (select 1 from app.device_price dp where dp.model_id = m.id and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer) order by m.sort limit 6) x))
      from app.howto g where g.slug = p_slug and g.published) end $$;
create function app.howto_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
begin
  update app.howto set title = trim(p ->> 'title'), summary = trim(p ->> 'summary'), body_md = p ->> 'body_md', minutes = coalesce((p ->> 'minutes')::integer, minutes), published = coalesce((p ->> 'published')::boolean, published), updated_on = current_date where slug = p ->> 'slug';
  if not found then raise exception 'That guide was not found.' using errcode = 'P0001'; end if;
  insert into app.indexnow_queue (path) values ('/guides/' || (p ->> 'slug')) on conflict do nothing;
  return jsonb_build_object('ok', true);
exception when check_violation then raise exception 'Check the lengths: title 20 to 60 characters, summary 70 to 160, text 400 or more.' using errcode = 'P0001';
end $$;
-- A comparison page: selling a model to us against the way people search for (a trade-in, a private sale). Our own
-- current prices and terms only; nothing is said about another company's prices.
create function app.seo_compare_page(p_channel text, p_model text) returns jsonb
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare m app.device_model; v_prices jsonb; v_n integer; v_top integer; v_low integer; v_updated date; v_reasons text[] := '{}';
begin
  if p_channel not in ('trade-in', 'private-sale') then return jsonb_build_object('status', 'not_found'); end if;
  select * into m from app.device_model where slug = p_model and active;
  if m.id is null then return jsonb_build_object('status', 'not_found'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('storage', storage, 'condition', condition, 'label', label, 'price_cents', price_cents) order by gsort, ssort), '[]'::jsonb), count(*), max(price_cents), min(price_cents), max(set_on)
    into v_prices, v_n, v_top, v_low, v_updated from (
      select dp.storage, dp.condition, g.label, g.sort gsort, case when dp.storage like '%TB' then 1024 else 1 end * regexp_replace(dp.storage, '[^0-9]', '', 'g')::integer ssort, dp.price_cents, dp.set_on
      from app.device_price dp join app.condition_grade g on g.id = dp.condition
      where dp.model_id = m.id and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer) x;
  if v_n = 0 then v_reasons := array_append(v_reasons, 'no current offer price'); end if;
  if v_n + 4 < app.setting_num('seo_min_facts', 8) then v_reasons := array_append(v_reasons, 'fewer page facts than the minimum'); end if;
  if not app.setting_bool('seo_index_compare', true) then v_reasons := array_append(v_reasons, 'family switched off'); end if;
  return jsonb_build_object('status', 'ok', 'index', array_length(v_reasons, 1) is null, 'reasons', to_jsonb(v_reasons), 'channel', p_channel,
    'model', jsonb_build_object('slug', m.slug, 'name', m.name, 'brand', m.brand, 'type', m.type_id), 'prices', v_prices, 'top_cents', v_top, 'low_cents', v_low, 'updated_on', v_updated,
    'quote_valid_days', app.setting_num('quote_valid_days', 7), 'return_days', app.setting_num('return_days', 7), 'payout_time', app.setting_text('payout_time_text', ''), 'payout_methods', app.payout_methods_text(),
    'related', (select coalesce(jsonb_agg(jsonb_build_object('slug', slug, 'name', name)), '[]'::jsonb) from (select o.slug, o.name from app.device_model o where o.active and o.type_id = m.type_id and o.id <> m.id
      and exists (select 1 from app.device_price dp where dp.model_id = o.id and dp.active and dp.set_on >= current_date - app.setting_num('price_max_age_days', 14)::integer) order by o.sort limit 6) r));
end $$;

-- Site search: models we buy (by name and by what people call them), guides, and the fixed pages.
create function app.site_search(p_q text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  with q as (select app.norm(p_q) n, lower(trim(p_q)) raw)
  select coalesce(jsonb_agg(jsonb_build_object('title', title, 'path', path, 'kind', kind, 'note', note) order by rank, title), '[]'::jsonb) from (
    select 'What is my ' || m.name || ' worth?' title, '/worth/' || m.slug path, 'Price' kind, case when exists (select 1 from app.device_price dp where dp.model_id = m.id and (app.price_current(m.id, dp.storage, dp.condition)).price_cents is not null) then 'Current prices by storage and condition' else 'Ask us for a price' end note, 1 rank
    from app.device_model m, q where m.active and length(q.n) >= 2 and (app.norm(m.name) like '%' || q.n || '%' or q.n like '%' || app.norm(m.name) || '%' or exists (select 1 from unnest(m.synonyms) y where app.norm(y) = q.n))
    union all select g.title, '/guides/' || g.slug, 'Guide', g.summary, 2 from app.howto g, q where g.published and length(q.raw) >= 3 and (lower(g.title) like '%' || q.raw || '%' or lower(g.summary) like '%' || q.raw || '%' or lower(g.body_md) like '%' || q.raw || '%')
    union all select f.title, f.path, 'Page', f.note, 3 from (values ('Devices we buy', '/devices', 'Every model with a current price'), ('Sell for a business', '/business', 'Bulk deals, pickup and one statement'), ('How it works', '/#how-it-works', 'Quote, send, inspection, payout'),
      ('Questions and answers', '/#faq', 'Payout, shipping, condition, data'), ('Contact us', '/#contact', 'Write or call'), ('Guides', '/guides', 'Get your device ready to sell')) f (title, path, note), q where length(q.raw) >= 3 and (lower(f.title) like '%' || q.raw || '%' or lower(f.note) like '%' || q.raw || '%')
    limit 30) r $$;
create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
-- The sitemap adds the comparison pages (models with a current price) and the guides.
select pg_temp.patch_fn('app.seo_sitemap()'::regprocedure,
  $o$m.n + 3 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_sell', true)$o$,
  $n$m.n + 3 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_sell', true)
    union all select '/compare/sell-vs-' || c.ch || '/' || m.slug, m.lastmod from models m cross join (values ('trade-in'), ('private-sale')) c (ch) where m.n + 4 >= app.setting_num('seo_min_facts', 8) and app.setting_bool('seo_index_compare', true)
    union all select '/guides', max(updated_on) from app.howto where published and app.setting_bool('seo_index_guides', true) having count(*) > 0
    union all select '/guides/' || slug, updated_on from app.howto where published and app.setting_bool('seo_index_guides', true)$n$);
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure,
  $o$    when 'admin_read:ai_usage' then return app.ai_usage_view(p);$o$,
  $n$    when 'admin_read:ai_usage' then return app.ai_usage_view(p);
    when 'admin_do:howto_save' then return app.howto_save(p);$n$);

revoke all on function app.howto_public(text), app.howto_save(jsonb), app.seo_compare_page(text, text), app.site_search(text) from public, anon, authenticated;
grant execute on function app.howto_public(text), app.seo_compare_page(text, text), app.site_search(text) to service_role;
update app.schema_marker set version = 36, applied_at = now();

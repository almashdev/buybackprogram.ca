-- 0178: outreach. Sales or an Admin keeps a list of shops that buy devices and of companies with many devices, and writes to
-- them; an Admin approves every batch first (almash REQ-150). Model: the reference platform's recruitment (0167), adapted.
-- See docs/changes/2027-01-02-0178_outreach.md.
--   1. Who: a company, its own published business address and where it stands (Canada's anti-spam law), or the consent noted.
--   2. What: three messages for each kind. An Admin edits the words; each side never reads of the other.
--   3. An Admin approves the exact text for each company. A batch holds that text, so later edits change nothing approved.
--   4. When: a daily limit, weekdays, daytime. At most the first message and two more, and none after an answer, an
--      unsubscribe, a bounce or a lead.
--   5. Off as shipped, and nothing leaves without our mailing address in Settings.
-- Nothing is sent or changed for anybody by this migration.
-- locks-ok: new tables, and triggers on lead, inbound_email, email_suppression and the outbox.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('outreach_enabled', 'false', 'Outreach: write to approved shops and companies (main switch)', 'outreach', false),
  ('outreach_per_day', '10', 'Outreach emails a day at most (0 sends none)', 'outreach', false),
  ('outreach_from_hour', '9', 'Outreach: first hour of the day to write, Monday to Friday, Toronto time', 'outreach', false),
  ('outreach_until_hour', '17', 'Outreach: hour of the day to stop writing', 'outreach', false),
  ('outreach_follow_days', '5', 'Outreach: days without an answer before the next message (two follow-ups at most)', 'outreach', false),
  ('outreach_batch_max', '25', 'Outreach: most companies in one batch for approval', 'outreach', false);
insert into app.notification_type (code, audience, category, label) values
  ('outreach_partner', 'seller', 'marketing', 'Outreach: shops that buy devices'),
  ('outreach_bulk', 'seller', 'marketing', 'Outreach: companies with many devices');
insert into app.todo_rule (src, role, admin_only, url) values ('outreach_batch', 'admin', 'Only an Admin approves who we write to.', '/staff/outreach?view=approve');
insert into app.guide_page values ('staff', 'outreach', '/staff/outreach');

-- ------------------------------------------------------------------ tables
create table app.outreach_batch (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('partner', 'bulk')),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused')),
  asked_by uuid references app.staff(id) on delete set null, asked_at timestamptz not null default now(),
  decided_by uuid references app.staff(id) on delete set null, decided_at timestamptz, why text check (length(why) <= 300)
);
create index outreach_batch_asked on app.outreach_batch (asked_by);
create index outreach_batch_decided on app.outreach_batch (decided_by);
create table app.outreach_prospect (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('partner', 'bulk')),
  company text not null check (length(company) between 2 and 120),
  place text not null check (length(place) between 2 and 80),
  website text check (length(website) <= 300), site_host text,
  email text not null unique check (email = lower(email)),
  basis text not null check (basis in ('published', 'consent')),
  found_url text check (length(found_url) <= 500), found_on date,
  consent_note text check (length(consent_note) <= 300), consent_on date,
  fits text not null check (length(fits) between 5 and 300),
  status text not null default 'ready' check (status in ('ready', 'asked', 'writing', 'done', 'replied', 'lead', 'unsubscribed', 'bounced', 'stopped')),
  sent integer not null default 0, last_at timestamptz,
  batch_id uuid references app.outreach_batch(id) on delete set null,
  lead_id uuid references app.lead(id) on delete set null,
  added_by uuid references app.staff(id) on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint outreach_prospect_source check (case basis when 'published' then site_host is not null and found_url is not null and found_on is not null else length(consent_note) >= 5 and consent_on is not null end)
);
create unique index outreach_prospect_host on app.outreach_prospect (site_host) where site_host is not null;
create index outreach_prospect_domain on app.outreach_prospect (split_part(email, '@', 2));
create index outreach_prospect_batch on app.outreach_prospect (batch_id);
create index outreach_prospect_lead on app.outreach_prospect (lead_id);
create index outreach_prospect_added on app.outreach_prospect (added_by);
create table app.outreach_event (
  id bigint generated always as identity primary key,
  prospect_id uuid not null references app.outreach_prospect(id) on delete cascade,
  at timestamptz not null default now(), what text not null check (length(what) between 2 and 400),
  staff_id uuid references app.staff(id) on delete set null
);
create index outreach_event_prospect on app.outreach_event (prospect_id, at desc);
create index outreach_event_staff on app.outreach_event (staff_id);
create table app.outreach_message (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references app.outreach_batch(id) on delete cascade,
  prospect_id uuid not null references app.outreach_prospect(id) on delete cascade,
  step integer not null check (step between 1 and 3),
  subject text not null, body text not null,
  status text not null default 'waiting' check (status in ('waiting', 'planned', 'queued', 'sent', 'stopped')),
  due_at timestamptz, queued_at timestamptz, sent_at timestamptz, tries integer not null default 0,
  outbox_id uuid references app.notification_outbox(id) on delete set null,
  unique (batch_id, prospect_id, step)
);
create index outreach_message_prospect on app.outreach_message (prospect_id);
create index outreach_message_outbox on app.outreach_message (outbox_id);
create index outreach_message_due on app.outreach_message (due_at) where status = 'planned';
create table app.outreach_words (
  kind text not null check (kind in ('partner', 'bulk')), step integer not null check (step between 1 and 3),
  subject text not null check (length(subject) between 5 and 90), body text not null check (length(body) between 20 and 1500),
  updated_at timestamptz not null default now(), updated_by uuid references app.staff(id) on delete set null,
  primary key (kind, step)
);
create index outreach_words_by on app.outreach_words (updated_by);
-- a pasted list, looked at before it is added: one for each person
create table app.outreach_import (
  staff_id uuid primary key references app.staff(id) on delete cascade, rows jsonb not null, created_at timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['outreach_batch', 'outreach_prospect', 'outreach_event', 'outreach_message', 'outreach_words', 'outreach_import'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

insert into app.outreach_words (kind, step, subject, body) values
  ('partner', 1, 'Working with {company}', E'I am {sender} from BuyBack Program. We work with used phones, tablets and laptops.\n\nI saw on your website that {company} buys devices too. We are looking for shops to work with. Would you like to hear how that could work for you?\n\nReply to this email. I will answer you myself.'),
  ('partner', 2, 'Is {company} open to working with us?', E'I wrote to you some days ago about working with shops like {company}.\n\nIf you are interested, reply with a good time to talk. If someone else decides this, tell me who and I will write to them.'),
  ('partner', 3, 'My last note to {company}', E'This is my last email about working together. I do not want to fill your inbox.\n\nIf the time is right later, reply to this email. It will still reach me.'),
  ('bulk', 1, 'Used phones and laptops at {company}', E'I am {sender} from BuyBack Program. We buy used phones, tablets and laptops from companies.\n\nDoes {company} have devices that nobody uses any more? Send us a list: the model, the storage and how many. We look at every device and send you one offer for the lot. You decide after you read it.\n\nReply to this email, or use the button below.'),
  ('bulk', 2, 'The old devices at {company}', E'I wrote to you some days ago about the phones, tablets and laptops that {company} no longer uses.\n\nA rough count is enough to start. Every device is wiped and listed on your statement.\n\nIf someone else looks after this, tell me who and I will write to them.'),
  ('bulk', 3, 'My last note to {company}', E'This is my last email about your used devices. I do not want to fill your inbox.\n\nWhen you replace your phones or laptops, reply to this email. It will still reach me.');

-- ------------------------------------------------------------------ 1. who
-- the domain of an address; null for free mail and home internet, which name a person and no company
create function app.outreach_domain(p_email text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when d = '' or d ~ '^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|rocketmail|icloud|aol|gmx|proton|protonmail|zoho|zohomail|yandex|hushmail|tutanota|fastmail)\.'
      or d in ('me.com', 'mac.com', 'mail.com', 'pm.me', 'hey.com', 'rogers.com', 'bell.net', 'sympatico.ca', 'shaw.ca', 'telus.net', 'videotron.ca', 'cogeco.ca', 'eastlink.ca', 'teksavvy.com', 'nbnet.nb.ca', 'sasktel.net', 'mts.net') then null else d end
  from (select lower(split_part(btrim(coalesce(p_email, '')), '@', 2)) as d) x $$;
create function app.outreach_host(p_url text) returns text language sql immutable set search_path = app, pg_temp as $$
  select regexp_replace(substring(lower(btrim(coalesce(p_url, ''))) from '^https?://([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?(?:[/?#]|$)'), '^www\.', '') $$;
-- first.last is one person; info, sales or head.office is the company
create function app.outreach_one_person(p_email text) returns boolean language sql immutable set search_path = app, pg_temp as $$
  select l ~ '^[a-z]{2,}[._-][a-z]{2,}$' and l !~ '(^|[._-])(info|sales|contact|customer|client|service|services|support|help|desk|office|head|admin|hello|team|general|enquiries|inquiries|procurement|purchasing|it|store|shop|repair|repairs|trade|business|accounts|reception|main|media|hr|assets?|facilities|recycling|partners?|buy|orders?|front|care|ask|mail|email|operations|management|canada|toronto|ontario)([._-]|$)'
  from (select lower(split_part(btrim(coalesce(p_email, '')), '@', 1)) as l) x $$;

-- One company as typed or pasted, cleaned, with `error` in plain words when it may not be kept.
create function app.outreach_clean(p jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare
  v_kind text := lower(btrim(coalesce(p ->> 'kind', ''))); v_company text := btrim(regexp_replace(coalesce(p ->> 'company', ''), '\s+', ' ', 'g')); v_place text := btrim(regexp_replace(coalesce(p ->> 'place', ''), '\s+', ' ', 'g'));
  v_site text := btrim(coalesce(p ->> 'website', '')); v_email text := lower(btrim(coalesce(p ->> 'email', ''))); v_url text := btrim(coalesce(p ->> 'found_url', '')); v_fits text := btrim(coalesce(p ->> 'fits', ''));
  v_note text := btrim(coalesce(p ->> 'consent_note', '')); v_basis text; v_host text; v_from text; v_on date; v_yes date; v_err text; v_today date := app.today_toronto();
begin
  v_kind := case when v_kind in ('partner', 'shop', 'partner shop') then 'partner' when v_kind in ('bulk', 'company', 'bulk seller', 'seller') then 'bulk' else v_kind end;
  if v_site <> '' and v_site !~* '^https?://' then v_site := 'https://' || v_site; end if;
  if v_url <> '' and v_url !~* '^https?://' then v_url := 'https://' || v_url; end if;
  v_host := app.outreach_host(v_site); v_from := app.outreach_host(v_url); v_basis := case when v_note <> '' then 'consent' else 'published' end;
  begin v_on := nullif(btrim(p ->> 'found_on'), '')::date; v_yes := nullif(btrim(p ->> 'consent_on'), '')::date; exception when others then v_err := 'Write each date like 2027-01-31.'; end;
  v_err := case when v_err is not null then v_err
    when v_kind not in ('partner', 'bulk') then 'Say which kind it is: partner (a shop that buys devices) or bulk (a company with many devices).'
    when length(v_company) not between 2 and 120 then 'Write the name of the company.'
    when concat(v_company, v_place, v_fits) ~ '[\u2014\u2013<>{}]' or v_company ~* '(https?://|www\.|@)' then 'Use the plain name of the company and the place, with no link, long dash or bracket.'
    when length(v_place) not between 2 and 80 then 'Write the place: the city or town.'
    when v_email !~ '^[a-z0-9._%+&''-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' or length(v_email) > 200 then 'That is not an email address.'
    when v_email ~ '@([a-z0-9-]+\.)*(buybackprogram|almash)\.ca$' then 'That is an address of our own.'
    when length(v_fits) not between 5 and 300 then 'Write why our message fits the work of this company.'
    when v_site <> '' and v_host is null or length(v_site) > 300 then 'The website is not a web address.'
    when v_host ~ '(^|\.)(facebook|instagram|linkedin|tiktok|twitter|x|youtube|yelp|yellowpages|pagesjaunes|kijiji|google|ebay|etsy|amazon)\.(com|ca)$' then 'Give the company''s own website, not its page on ' || v_host || '.'
    when v_basis = 'consent' and (length(v_note) not between 5 and 300 or v_yes is null) then 'Write how and on which day they agreed to hear from us.'
    when v_basis = 'consent' and v_yes > v_today or v_on > v_today then 'That day has not come yet.'
    when v_basis = 'consent' then null
    when app.outreach_domain(v_email) is null then 'That is a free or home address. Use the business address on their website, or record that they agreed.'
    when app.outreach_one_person(v_email) then 'That looks like the address of one person. Use the general address of the company, or record that they agreed.'
    when v_host is null then 'Add the website of the company.'
    when v_from is null or length(v_url) > 500 then 'Add the web page where you found the address.'
    when not (v_from = v_host or v_from like '%.' || v_host or v_host like '%.' || v_from) then 'The page where you found the address is not on their website. We write only to an address the company published itself.'
    when v_on is null then 'Add the day you found the address.'
    when not coalesce((p ->> 'no_refusal')::boolean, false) then 'Check that the page does not ask for no sales email, and tick the box.' end;
  return jsonb_build_object('kind', v_kind, 'company', v_company, 'place', v_place, 'website', nullif(v_site, ''), 'site_host', v_host, 'email', v_email, 'basis', v_basis, 'found_url', nullif(v_url, ''), 'found_on', v_on,
    'consent_note', nullif(v_note, ''), 'consent_on', v_yes, 'fits', v_fits, 'error', v_err);
end $$;

-- Somebody we may not write to for the first time: we know them already, or they asked for no mail. Null when we may.
create function app.outreach_known(p_email text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when exists (select 1 from app.email_suppression where address = e and reason = 'unsubscribe') or not app.email_may_send(e, 'marketing')
      or (select c.status from app.contact_consent c where lower(btrim(c.email)) = e and c.channel = 'email' order by c.at desc, c.id desc limit 1) = 'withdrawn' then 'They asked for no email, or this address sends mail back.'
    when exists (select 1 from app.staff where lower(email) = e) then 'That is an address of our own team.'
    when app.seller_for_email(e) is not null then 'They sell to us already. Write to them from their sale.'
    when exists (select 1 from app.lead where lower(email) = e or (d is not null and email is not null and lower(split_part(email, '@', 2)) = d)) then 'They wrote to us already: see Leads.' end
  from (select lower(btrim(p_email)) as e, app.outreach_domain(p_email) as d) x $$;
create function app.outreach_twice(p_email text, p_host text, p_not uuid default null) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select 'This company is on the list already: ' || o.company || ', ' || o.place || '.' from app.outreach_prospect o
   where o.id is distinct from p_not and (o.email = lower(btrim(p_email)) or o.site_host = p_host or (app.outreach_domain(p_email) is not null and split_part(o.email, '@', 2) = app.outreach_domain(p_email))) limit 1 $$;
-- The company an address belongs to: the address itself, else the same company domain.
create function app.outreach_match(p_email text) returns uuid language sql stable security definer set search_path = app, pg_temp as $$
  select o.id from app.outreach_prospect o, (select lower(btrim(p_email)) as e, app.outreach_domain(p_email) as d) x
   where o.email = x.e or (x.d is not null and (o.site_host = x.d or split_part(o.email, '@', 2) = x.d)) order by (o.email = x.e) desc, o.created_at limit 1 $$;
create function app.outreach_note(p_id uuid, p_what text) returns void language sql security definer set search_path = app, pg_temp as $$
  insert into app.outreach_event (prospect_id, what, staff_id) values (p_id, left(p_what, 400), app.staff_now()) $$;

create function app.outreach_put(c jsonb) returns uuid language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  insert into app.outreach_prospect (kind, company, place, website, site_host, email, basis, found_url, found_on, consent_note, consent_on, fits, added_by)
  values (c ->> 'kind', c ->> 'company', c ->> 'place', c ->> 'website', c ->> 'site_host', c ->> 'email', c ->> 'basis', c ->> 'found_url', (c ->> 'found_on')::date, c ->> 'consent_note', (c ->> 'consent_on')::date, c ->> 'fits', app.staff_now()) returning id into v;
  perform app.outreach_note(v, 'Added to the list. ' || case c ->> 'basis' when 'published' then 'The address was on ' || left(c ->> 'found_url', 200) || ' on ' || (c ->> 'found_on') || '.' else 'They agreed on ' || (c ->> 'consent_on') || ': ' || left(c ->> 'consent_note', 250) end);
  return v;
end $$;
create function app.outreach_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare c jsonb := app.outreach_clean(p); o app.outreach_prospect; v uuid := nullif(p ->> 'id', '')::uuid; v_err text;
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  if v is not null then
    select * into o from app.outreach_prospect where id = v for update;
    if o.id is null then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
    if o.status <> 'ready' or o.sent > 0 then raise exception 'Its message is approved, waits for approval or was sent, so it cannot be changed now.' using errcode = 'P0001'; end if;
  end if;
  v_err := coalesce(c ->> 'error', app.outreach_twice(c ->> 'email', c ->> 'site_host', v), app.outreach_known(c ->> 'email'));
  if v_err is not null then raise exception '%', v_err using errcode = 'P0001'; end if;
  if v is null then v := app.outreach_put(c);
  else
    update app.outreach_prospect set kind = c ->> 'kind', company = c ->> 'company', place = c ->> 'place', website = c ->> 'website', site_host = c ->> 'site_host', email = c ->> 'email', basis = c ->> 'basis', found_url = c ->> 'found_url', found_on = (c ->> 'found_on')::date,
      consent_note = c ->> 'consent_note', consent_on = (c ->> 'consent_on')::date, fits = c ->> 'fits', updated_at = now() where id = v;
    perform app.outreach_note(v, 'Changed: ' || (c ->> 'email') || ', ' || case c ->> 'basis' when 'published' then 'found on ' || left(c ->> 'found_url', 200) || ' on ' || (c ->> 'found_on') else 'they agreed on ' || (c ->> 'consent_on') || ': ' || left(c ->> 'consent_note', 200) end);
  end if;
  perform app.live_bump(array['outreach']);
  return jsonb_build_object('ok', true, 'id', v);
end $$;

-- A pasted list: what each line would do, before anything is added. `again` is a company named twice in the same list.
create function app.outreach_look(p_rows jsonb) returns jsonb language plpgsql stable security definer set search_path = app, pg_temp as $$
declare r record; c jsonb; v_out jsonb := '[]'; v_seen text[] := '{}'; v_err text; v_keys text[];
begin
  for r in select x, n from jsonb_array_elements(p_rows) with ordinality t(x, n) order by n loop
    c := app.outreach_clean(r.x);
    v_keys := array_remove(array['h:' || (c ->> 'site_host'), 'd:' || coalesce(app.outreach_domain(c ->> 'email'), c ->> 'email')], null);
    v_err := coalesce(c ->> 'error', case when v_seen && v_keys then 'This company is in your list twice.' end, app.outreach_twice(c ->> 'email', c ->> 'site_host'), app.outreach_known(c ->> 'email'));
    if c ->> 'error' is null then v_seen := v_seen || v_keys; end if;
    v_out := v_out || jsonb_build_object('line', r.n, 'company', c ->> 'company', 'place', c ->> 'place', 'email', c ->> 'email', 'kind', c ->> 'kind', 'ok', v_err is null, 'why', v_err, 'row', r.x);
  end loop;
  return v_out;
end $$;
create function app.outreach_import_look(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; n integer;
begin
  if jsonb_typeof(p -> 'rows') is distinct from 'array' or jsonb_array_length(p -> 'rows') = 0 then raise exception 'Paste the row of column names and at least one company.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p -> 'rows') > 500 then raise exception 'That list is longer than 500 companies. Split it.' using errcode = 'P0001'; end if;
  v := app.outreach_look(p -> 'rows');
  insert into app.outreach_import (staff_id, rows) values (app.staff_now(), v) on conflict (staff_id) do update set rows = excluded.rows, created_at = now();
  select count(*) into n from jsonb_array_elements(v) x where (x ->> 'ok')::boolean;
  return jsonb_build_object('ok', true, 'good', n, 'bad', jsonb_array_length(v) - n);
end $$;
create function app.outreach_import_add(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb; r jsonb; n integer := 0; v_rows jsonb;
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  delete from app.outreach_import where staff_id = app.staff_now() returning rows into v_rows;
  if v_rows is null then raise exception 'There is no list to add. Paste it first.' using errcode = 'P0001'; end if;
  if coalesce((p ->> 'drop')::boolean, false) then return jsonb_build_object('ok', true, 'added', 0); end if;
  -- looked at again: another person may have added one of them meanwhile
  v := app.outreach_look((select jsonb_agg(x -> 'row') from jsonb_array_elements(v_rows) x where (x ->> 'ok')::boolean));
  for r in select x from jsonb_array_elements(v) x where (x ->> 'ok')::boolean loop perform app.outreach_put(app.outreach_clean(r -> 'row')); n := n + 1; end loop;
  if n = 0 then raise exception 'No company in this list can be added.' using errcode = 'P0001'; end if;
  perform app.live_bump(array['outreach']);
  return jsonb_build_object('ok', true, 'added', n);
end $$;

-- ------------------------------------------------------------------ 2. the words
-- What is wrong with the words of one side, or null. Each side never reads of the other.
create function app.outreach_words_error(p_kind text, p_text text) returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case
    when t ~ '[\u2014\u2013]' then 'Use a comma or a full stop instead of a long dash.'
    when regexp_replace(t, '\{(company|place|sender)\}', '', 'g') ~ '[{}<>]' then 'Use only {company}, {place} and {sender} between brackets.'
    when t ~* '(https?://|www\.)' then 'Leave links out of the words. The email to companies has its own button.'
    when p_kind = 'partner' and t ~* '(\$|%|\m(prices?|pricing|priced|quotes?|payouts?|sellers?|dollars?|cad)\M|\mwe (buy|pay)\M)' then 'A shop never reads what we pay or whom we buy from. Take out "' || substring(t from '(?i)(\$|%|\m(?:prices?|pricing|priced|quotes?|payouts?|sellers?|dollars?|cad)\M|\mwe (?:buy|pay)\M)') || '".'
    when p_kind = 'bulk' and t ~* '\m(partners?|partnerships?|wholesale\w*|resale|resell\w*|re-sell\w*|buyers?|dealers?|refurbish\w*|shops?|we sell)\M' then 'A company that sells to us never reads about the shops we work with. Take out "' || substring(t from '(?i)\m(?:partners?|partnerships?|wholesale\w*|resale|resell\w*|re-sell\w*|buyers?|dealers?|refurbish\w*|shops?|we sell)\M') || '".'
    else app.contact_out_error(t, '') end
  from (select coalesce(p_text, '') as t) x $$;
create function app.outreach_words_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare w app.outreach_words; v_subject text := btrim(regexp_replace(coalesce(p ->> 'subject', ''), '\s+', ' ', 'g')); v_body text := btrim(replace(coalesce(p ->> 'body', ''), E'\r', ''), E' \n\t'); v_err text;
begin
  select * into w from app.outreach_words where kind = p ->> 'kind' and step::text = p ->> 'step' for update;
  if w.kind is null then raise exception 'That message was not found.' using errcode = 'P0001'; end if;
  if length(v_subject) not between 5 and 90 or length(v_body) not between 20 and 1500 then raise exception 'The subject takes 5 to 90 characters, the message 20 to 1,500.' using errcode = 'P0001'; end if;
  v_err := app.outreach_words_error(w.kind, v_subject || E'\n' || v_body);
  if v_err is not null then raise exception '%', v_err using errcode = 'P0001'; end if;
  update app.outreach_words set subject = v_subject, body = v_body, updated_at = now(), updated_by = app.staff_now() where kind = w.kind and step = w.step;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'outreach_words_save', w.kind || ' ' || w.step, jsonb_build_object('old', jsonb_build_object('subject', w.subject, 'body', w.body), 'new', jsonb_build_object('subject', v_subject, 'body', v_body)));
  return jsonb_build_object('ok', true);
end $$;
create function app.outreach_fill(p_text text, o app.outreach_prospect, p_sender text) returns text language sql immutable set search_path = app, pg_temp as $$
  select replace(replace(replace(p_text, '{sender}', p_sender), '{place}', o.place), '{company}', o.company) $$;

-- ------------------------------------------------------------------ 3. an Admin approves
create function app.outreach_ask(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_ids uuid[]; v_kinds text[]; v_kind text := p ->> 'kind'; v_max integer := greatest(app.setting_num('outreach_batch_max', 25)::integer, 1); v uuid; v_sender text; n integer;
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  select array_agg(id), array_agg(distinct kind) into v_ids, v_kinds from (select id, kind from app.outreach_prospect o where status = 'ready'
    and case when jsonb_typeof(p -> 'ids') = 'array' then o.id::text in (select jsonb_array_elements_text(p -> 'ids')) when p ->> 'id' is not null then o.id::text = p ->> 'id' else o.kind = v_kind end
    order by created_at desc, id limit case when jsonb_typeof(p -> 'ids') = 'array' then null else v_max end) x;
  if v_ids is null then raise exception 'Choose at least one company that is ready.' using errcode = 'P0001'; end if;
  if cardinality(v_kinds) > 1 then raise exception 'Choose shops or companies, not both in one batch.' using errcode = 'P0001'; end if;
  if cardinality(v_ids) > v_max then raise exception 'A batch holds % companies at most. Choose fewer.', v_max using errcode = 'P0001'; end if;
  v_sender := coalesce((select nullif(app.first_name(name), 'there') from app.staff where id = app.staff_now() and nullif(btrim(name), '') is not null), 'the team');
  insert into app.outreach_batch (kind, asked_by) values (v_kinds[1], app.staff_now()) returning id into v;
  -- the exact text an Admin reads is the text that goes out
  insert into app.outreach_message (batch_id, prospect_id, step, subject, body)
    select v, o.id, w.step, app.outreach_fill(w.subject, o, v_sender), app.outreach_fill(w.body, o, v_sender) from app.outreach_prospect o join app.outreach_words w on w.kind = o.kind where o.id = any(v_ids);
  update app.outreach_prospect set status = 'asked', batch_id = v, updated_at = now() where id = any(v_ids);
  get diagnostics n = row_count;
  perform app.outreach_note(x, 'Sent to an Admin for approval.') from unnest(v_ids) x;
  insert into app.todo (title, detail, due, priority, source, kind, role, url) values ('Approve ' || n || case v_kinds[1] when 'partner' then ' outreach emails to shops' else ' outreach emails to companies' end, 'Read who gets which message, then approve or send it back.', app.today_toronto(), 2, 'outreach_batch:' || v, 'outreach_batch', 'admin', '/staff/outreach?view=approve');
  perform app.live_bump(array['outreach', 'todos']);
  return jsonb_build_object('ok', true, 'id', v, 'companies', n);
end $$;
-- a batch with nobody left in it is over, and so is its To do
create function app.outreach_batch_empty(p_batch uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if p_batch is null or exists (select 1 from app.outreach_prospect where batch_id = p_batch and status = 'asked') then return; end if;
  update app.outreach_batch set status = 'refused', decided_at = now(), decided_by = app.staff_now(), why = 'Nobody is left in it.' where id = p_batch and status = 'waiting';
  update app.todo set done_at = now() where source = 'outreach_batch:' || p_batch and done_at is null;
end $$;
-- It ends here: what waits is stopped, an email still in the outbox does not leave. A lead stays a lead.
create function app.outreach_end(p_id uuid, p_status text, p_what text, p_lead uuid default null) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.outreach_prospect; v_out uuid[];
begin
  -- one order of locks everywhere: the outbox, the company, its messages. The outbox writes its result in that order too.
  perform 1 from app.notification_outbox where id in (select outbox_id from app.outreach_message where prospect_id = p_id and status = 'queued') order by id for update;
  select * into o from app.outreach_prospect where id = p_id for update;
  if o.id is null or (o.status = 'lead' and p_status = 'lead' and o.lead_id is not null) then return; end if;
  if o.status not in ('lead', p_status) and not (p_status in ('replied', 'stopped') and o.status in ('unsubscribed', 'bounced')) then
    update app.outreach_prospect set status = p_status, updated_at = now() where id = p_id;
  end if;
  if p_lead is not null then update app.outreach_prospect set lead_id = p_lead where id = p_id; end if;
  if o.status is distinct from p_status or p_status = 'replied' then perform app.outreach_note(p_id, p_what); end if;
  select array_agg(outbox_id) into v_out from app.outreach_message where prospect_id = p_id and status = 'queued' and outbox_id is not null;
  update app.outreach_message set status = 'stopped', due_at = null where prospect_id = p_id and status in ('waiting', 'planned', 'queued');
  update app.notification_outbox set status = 'suppressed', claimed_at = null, last_error = 'outreach ended for this company' where id = any(v_out) and status = 'queued' and coalesce(claimed_at < now() - interval '5 minutes', true);
  if o.status = 'asked' then perform app.outreach_batch_empty(o.batch_id); end if;
  perform app.live_bump(array['outreach']);
end $$;
create function app.outreach_decide(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare b app.outreach_batch; o app.outreach_prospect; v_why text := left(btrim(coalesce(p ->> 'why', '')), 300); v_known text; n integer := 0; v_yes boolean := coalesce((p ->> 'approve')::boolean, false);
begin
  if app.role_now() is distinct from 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  select * into b from app.outreach_batch where id = (p ->> 'id')::uuid for update;
  if b.id is null or b.status <> 'waiting' then raise exception 'This batch is decided already.' using errcode = 'P0001'; end if;
  if not v_yes and length(v_why) < 5 then raise exception 'Write why, so the person who asked can change it.' using errcode = 'P0001'; end if;
  for o in select * from app.outreach_prospect where batch_id = b.id and status = 'asked' for update loop
    if not v_yes then
      update app.outreach_prospect set status = 'ready', batch_id = null, updated_at = now() where id = o.id;
      update app.outreach_message set status = 'stopped' where batch_id = b.id and prospect_id = o.id;
      perform app.outreach_note(o.id, 'An Admin sent it back: ' || v_why);
      continue;
    end if;
    v_known := app.outreach_known(o.email);
    if v_known is not null then perform app.outreach_end(o.id, 'stopped', 'Not written to. ' || v_known); continue; end if;
    update app.outreach_prospect set status = 'writing', updated_at = now() where id = o.id;
    update app.outreach_message set status = 'planned', due_at = now() where batch_id = b.id and prospect_id = o.id and step = 1;
    perform app.outreach_note(o.id, 'An Admin approved the messages.');
    n := n + 1;
  end loop;
  -- each one left since it was asked: the batch closed itself
  if v_yes and n = 0 then return jsonb_build_object('ok', true, 'companies', 0); end if;
  update app.outreach_batch set status = case when v_yes then 'approved' else 'refused' end, decided_by = app.staff_now(), decided_at = now(), why = nullif(v_why, '') where id = b.id;
  update app.todo set done_at = now() where source = 'outreach_batch:' || b.id and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (coalesce(app.staff_now()::text, 'system'), 'outreach_decide', b.id::text, jsonb_build_object('approved', v_yes, 'companies', n, 'why', v_why));
  perform app.live_bump(array['outreach', 'todos']);
  return jsonb_build_object('ok', true, 'companies', n);
end $$;
create function app.outreach_leave_out(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.outreach_prospect;
begin
  if app.role_now() is distinct from 'admin' then raise exception 'This is for administrators.' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  select * into o from app.outreach_prospect where id = (p ->> 'id')::uuid for update;
  if o.id is null or o.status <> 'asked' then raise exception 'This company does not wait for approval.' using errcode = 'P0001'; end if;
  update app.outreach_prospect set status = 'ready', batch_id = null, updated_at = now() where id = o.id;
  delete from app.outreach_message where batch_id = o.batch_id and prospect_id = o.id;
  perform app.outreach_note(o.id, 'An Admin took it out of the batch.');
  perform app.outreach_batch_empty(o.batch_id);
  perform app.live_bump(array['outreach', 'todos']);
  return jsonb_build_object('ok', true);
end $$;
create function app.outreach_stop(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.outreach_prospect; v_why text := left(btrim(coalesce(p ->> 'why', '')), 300);
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  select * into o from app.outreach_prospect where id = (p ->> 'id')::uuid;
  if o.id is null then raise exception 'That company was not found.' using errcode = 'P0001'; end if;
  if o.status not in ('ready', 'asked', 'writing', 'done') then raise exception 'We write no more to this company already.' using errcode = 'P0001'; end if;
  perform app.outreach_end(o.id, 'stopped', 'Stopped by a person' || case when v_why <> '' then ': ' || v_why else '.' end);
  return jsonb_build_object('ok', true);
end $$;
-- put back by a person, only when nothing was ever sent: three messages are the most one company gets
create function app.outreach_again(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.outreach_prospect; v_err text;
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  select * into o from app.outreach_prospect where id = (p ->> 'id')::uuid for update;
  if o.id is null or o.status <> 'stopped' then raise exception 'Only a company that a person stopped can be put back.' using errcode = 'P0001'; end if;
  if o.sent > 0 then raise exception 'We wrote to this company already, so it stays stopped.' using errcode = 'P0001'; end if;
  v_err := app.outreach_known(o.email);
  if v_err is not null then raise exception '%', v_err using errcode = 'P0001'; end if;
  update app.outreach_prospect set status = 'ready', batch_id = null, updated_at = now() where id = o.id;
  perform app.outreach_note(o.id, 'Put back on the list.');
  perform app.live_bump(array['outreach']);
  return jsonb_build_object('ok', true);
end $$;

-- ------------------------------------------------------------------ 4. writing
-- Why nothing may leave, or null.
create function app.outreach_block() returns text language sql stable security definer set search_path = app, pg_temp as $$
  select case when not app.setting_bool('outreach_enabled', false) then 'off'
    when btrim(app.setting_text('company_address', '')) = '' then 'address'
    when app.setting_num('outreach_per_day', 10) <= 0 or app.setting_num('marketing_per_day', 90) <= 0 or app.setting_num('email_daily_cap', 500) <= 0 or not app.setting_bool('email_ses_enabled', true) then 'limit' end $$;
create function app.outreach_hours(p_now timestamptz default now()) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select extract(isodow from t) < 6 and extract(hour from t) >= app.setting_num('outreach_from_hour', 9) and extract(hour from t) < app.setting_num('outreach_until_hour', 17) from (select p_now at time zone 'America/Toronto' as t) x $$;
-- Every minute, before the outbox runs. What may not leave now goes back in the plan, so an email never leaves at night or with the switch off.
create function app.outreach_tick(p_now timestamptz default now()) returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare m record; v_from timestamptz := date_trunc('day', p_now at time zone 'America/Toronto') at time zone 'America/Toronto'; v_room integer; v_id uuid; v_err text; n integer := 0; v_back uuid[]; v_days integer := greatest(app.setting_num('outreach_follow_days', 5)::integer, 1);
begin
  perform pg_advisory_xact_lock(hashtext('app.outreach'));
  delete from app.outreach_import where created_at < p_now - interval '7 days';
  for v_id in select o.id from app.outreach_prospect o where o.status = 'writing' and o.last_at < p_now - make_interval(days => v_days) and not exists (select 1 from app.outreach_message x where x.prospect_id = o.id and x.status in ('waiting', 'planned', 'queued')) loop
    update app.outreach_prospect set status = 'done', updated_at = p_now where id = v_id;
    perform app.outreach_note(v_id, 'No answer after the last message. We write no more.');
  end loop;
  if app.outreach_block() is not null or not app.outreach_hours(p_now) then
    perform 1 from app.notification_outbox where code like 'outreach\_%' and status = 'queued' order by id for update;
    with q as (select x.id, x.outbox_id from app.outreach_message x join app.notification_outbox b on b.id = x.outbox_id where x.status = 'queued' and b.status = 'queued' and coalesce(b.claimed_at < now() - interval '5 minutes', true)),
      u as (update app.outreach_message x set status = 'planned', outbox_id = null, queued_at = null from q where x.id = q.id)
      select array_agg(outbox_id) into v_back from q;
    update app.notification_outbox set status = 'suppressed', claimed_at = null, last_error = 'outreach waits: the switch, the address or the hours' where id = any(v_back);
    return 0;
  end if;
  select least(app.setting_num('outreach_per_day', 10)::integer - (select count(*) from app.outreach_message where queued_at >= v_from and queued_at < v_from + interval '1 day' and status in ('queued', 'sent')),
    app.setting_num('marketing_per_day', 90)::integer - (select count(*) from app.notification_outbox where category = 'marketing' and status in ('queued', 'sent') and greatest(created_at, send_after) >= v_from and greatest(created_at, send_after) < v_from + interval '1 day')) into v_room;
  for m in select x.*, o.email, o.company, o.kind, o.basis, o.site_host, o.sent as had from app.outreach_message x join app.outreach_prospect o on o.id = x.prospect_id
            where x.status = 'planned' and x.due_at <= p_now and o.status = 'writing' order by x.step desc, x.due_at, x.id limit greatest(v_room, 0) for update of x, o loop
    v_err := app.outreach_known(m.email);
    if v_err is not null then perform app.outreach_end(m.prospect_id, 'stopped', 'We write no more. ' || v_err); continue; end if;
    v_id := app.notify('outreach_' || m.kind, m.email, jsonb_build_object('subject', m.subject, 'paragraphs', (select jsonb_agg(jsonb_build_object('text', t.para) order by t.ord) from regexp_split_to_table(m.body, '\n\s*\n') with ordinality t(para, ord)), 'company_address', app.setting_text('company_address', ''),
      'contact_reason', case m.basis when 'published' then m.company || ' published this address for its business on ' || m.site_host else 'you agreed to hear from BuyBack Program' end), 'outreach:' || m.id || ':' || m.tries + 1);
    if v_id is null or (select status from app.notification_outbox where id = v_id) <> 'queued' then perform app.outreach_end(m.prospect_id, 'stopped', 'We may not send offers to this address.'); continue; end if;
    update app.outreach_message set status = 'queued', queued_at = p_now, tries = tries + 1, outbox_id = v_id where id = m.id;
    n := n + 1;
  end loop;
  if n > 0 then perform app.live_bump(array['outreach']); end if;
  return n;
end $$;

-- what became of the email
create function app.outreach_mail_done() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare m app.outreach_message;
begin
  perform 1 from app.outreach_prospect where id = (select prospect_id from app.outreach_message where outbox_id = new.id) for update;
  select * into m from app.outreach_message where outbox_id = new.id for update;
  if m.id is null then return null; end if;
  if new.status = 'sent' then
    -- an email already on its way when the company ended was sent all the same
    update app.outreach_message set status = 'sent', sent_at = coalesce(new.sent_at, now()) where id = m.id;
    update app.outreach_prospect set sent = sent + 1, last_at = coalesce(new.sent_at, now()), updated_at = now() where id = m.prospect_id;
    update app.outreach_message set status = 'planned', due_at = coalesce(new.sent_at, now()) + make_interval(days => greatest(app.setting_num('outreach_follow_days', 5)::integer, 1)) where batch_id = m.batch_id and prospect_id = m.prospect_id and step = m.step + 1 and status = 'waiting';
    perform app.outreach_note(m.prospect_id, case m.step when 1 then 'First message sent.' else 'Follow-up ' || m.step - 1 || ' sent.' end);
  elsif new.status = 'failed' and m.status = 'queued' then
    perform app.outreach_end(m.prospect_id, 'bounced', 'The email could not be delivered.');
  elsif new.status = 'suppressed' and m.status = 'queued' then
    update app.outreach_message set status = 'planned', outbox_id = null, queued_at = null where id = m.id;
  end if;
  perform app.live_bump(array['outreach']);
  return null;
end $$;
create trigger outreach_mail_done after update of status on app.notification_outbox for each row
  when (new.code like 'outreach\_%' and new.status is distinct from old.status) execute function app.outreach_mail_done();

-- an unsubscribe or a bounce
create function app.outreach_no_mail() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid;
begin
  select id into v from app.outreach_prospect where email = new.address;
  if v is not null then perform app.outreach_end(v, case new.reason when 'bounce' then 'bounced' else 'unsubscribed' end, case new.reason when 'bounce' then 'The address sends our mail back.' when 'complaint' then 'They marked our email as spam. We write no more.' else 'They unsubscribed. We write no more.' end); end if;
  return null;
end $$;
create trigger outreach_no_mail after insert or update of reason on app.email_suppression for each row execute function app.outreach_no_mail();

-- a filled form, a call or an answer that made a lead: the same company is one record
create function app.outreach_lead_join() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare o app.outreach_prospect;
begin
  select * into o from app.outreach_prospect where id = app.outreach_match(new.email);
  if o.id is null or o.lead_id is not null then return null; end if;
  perform app.outreach_end(o.id, 'lead', 'They came to us and are a lead now.', new.id);
  insert into app.lead_note (lead_id, body, kind) values (new.id, 'From our outreach: ' || o.company || ', ' || o.place || ', ' || case o.kind when 'partner' then 'a shop that buys devices' else 'a company with many devices' end || '. ' || case o.sent when 0 then 'We had not written to them.' when 1 then 'We wrote to them once.' else 'We wrote to them ' || o.sent || ' times.' end, 'status');
  return null;
end $$;
create trigger outreach_lead_join after insert or update of email on app.lead for each row when (new.email is not null) execute function app.outreach_lead_join();
create function app.outreach_answer() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
declare v uuid := app.outreach_match(new.from_address);
begin
  if v is not null then perform app.outreach_end(v, case when new.lead_id is null then 'replied' else 'lead' end, 'They wrote to us by email.', new.lead_id); end if;
  return null;
end $$;
-- an automatic answer (out of office) is no answer, and one that asks for no more mail unsubscribed already
create trigger outreach_answer after insert on app.inbound_email for each row when (new.matched <> 'ignored' and coalesce(new.why, '') not in ('automatic', 'stop')) execute function app.outreach_answer();

create function app.outreach_wrote(p_from text) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select exists (select 1 from app.outreach_prospect where id = app.outreach_match(p_from) and sent > 0) $$;
-- "stop" or "take us off your list" from a company we wrote to unsubscribes it: no lead, no email back
create function app.outreach_reply_stop(p_from text, p_subject text, p_body text) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_email text;
begin
  -- only a line that says nothing else: "Stop by on Tuesday" and "Don't email, call me" are answers a person reads
  if not app.outreach_wrote(p_from) or not (split_part(ltrim(coalesce(p_body, ''), E' \t\r\n'), E'\n', 1)
      ~* '^\W*(please\W+)?(stop|unsubscribe|remove|take (me|us|this|our)|(do not|don.?t) (e-?mail|contact|write|message)|no more (e-?)?(mail|messages?))s?(\W+(me|us|this|these|it|our|my|e-?mail|e-?mails|mail|address|company|from|off|of|your|the|mailing|list|lists|again|any|more|anymore|further|please|thanks|thank|you|now|all|sending|writing|contacting|emailing|messaging|messages?|to))*\W*$'
    or coalesce(p_subject, '') ~* '^\W*(stop|unsubscribe)\W*$') then return false; end if;
  select email into v_email from app.outreach_prospect where id = app.outreach_match(p_from);
  perform app.unsubscribe_email(v_email);
  if lower(btrim(p_from)) <> v_email then perform app.unsubscribe_email(p_from); end if;
  return true;
end $$;
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$  v_seller := app.seller_for_email(v_from);$o$, $n$  if app.outreach_reply_stop(v_from, v_subject, v_body) then return app._inbound_set_aside(p, v_from, 'stop'); end if;
  v_seller := app.seller_for_email(v_from);$n$);
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$if v_seller is not null or exists$o$, $n$if v_seller is not null or app.outreach_wrote(v_from) or exists$n$);
select pg_temp.patch_fn('app._inbound_set_aside(jsonb,text,text)'::regprocedure, $o$'pitch', 'spam')$o$, $n$'pitch', 'spam', 'stop')$n$);
-- one that waits in the outbox stays there once the switch is off or the writing hours are over
select pg_temp.patch_fn('app.outbox_due(integer)'::regprocedure, $o$where status = 'queued' and rendered_at is not null and send_after <= now() and$o$, $n$where status = 'queued' and rendered_at is not null and send_after <= now()
      and (coalesce(code, '') not in ('outreach_partner', 'outreach_bulk') or (app.outreach_block() is null and app.outreach_hours())) and$n$);
-- a person who asks us to erase them is off this list too
select pg_temp.patch_fn('app.lead_erase(text,text)'::regprocedure, $o$  delete from app.lead_capture l$o$, $n$  delete from app.outreach_prospect where email = lower(btrim(p_email));
  delete from app.lead_capture l$n$);

-- ------------------------------------------------------------------ 5. what staff read
create function app.outreach_state() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('block', app.outreach_block(), 'open_now', app.outreach_hours(), 'per_day', app.setting_num('outreach_per_day', 10), 'from_hour', app.setting_num('outreach_from_hour', 9), 'until_hour', app.setting_num('outreach_until_hour', 17),
    'follow_days', greatest(app.setting_num('outreach_follow_days', 5)::integer, 1), 'batch_max', greatest(app.setting_num('outreach_batch_max', 25)::integer, 1),
    'today', (select count(*) from app.outreach_message where status in ('queued', 'sent') and queued_at >= app.today_toronto()::timestamp at time zone 'America/Toronto')) $$;
create function app.outreach_row(o app.outreach_prospect) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('id', o.id, 'kind', o.kind, 'company', o.company, 'place', o.place, 'website', o.website, 'email', o.email, 'basis', o.basis, 'found_url', o.found_url, 'found_on', o.found_on, 'consent_note', o.consent_note, 'consent_on', o.consent_on, 'fits', o.fits,
    'status', o.status, 'sent', o.sent, 'last_at', o.last_at, 'created_at', o.created_at, 'lead_id', (select coalesce(l.merged_into, l.id) from app.lead l where l.id = o.lead_id), 'added_by', (select name from app.staff where id = o.added_by),
    'queued', exists (select 1 from app.outreach_message m where m.prospect_id = o.id and m.status = 'queued'), 'next_at', (select min(due_at) from app.outreach_message m where m.prospect_id = o.id and m.status = 'planned')) $$;
create function app.outreach_messages(p_prospect uuid, p_batch uuid) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('step', step, 'subject', subject, 'body', body, 'status', status, 'due_at', due_at, 'sent_at', sent_at) order by step), '[]'::jsonb) from app.outreach_message where prospect_id = p_prospect and batch_id = p_batch $$;
create function app.outreach_board(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('state', app.outreach_state(),
    'counts', (select jsonb_build_object('ready', count(*) filter (where status = 'ready'), 'asked', count(*) filter (where status = 'asked'), 'writing', count(*) filter (where status = 'writing'), 'answers', count(*) filter (where status in ('replied', 'lead')), 'ended', count(*) filter (where status in ('done', 'unsubscribed', 'bounced', 'stopped')), 'all', count(*)) from app.outreach_prospect),
    'rows', case when coalesce(p ->> 'view', 'list') = 'list' then (select coalesce(jsonb_agg(app.outreach_row(o) order by o.created_at desc, o.id), '[]'::jsonb) from (select * from app.outreach_prospect order by created_at desc, id limit 500) o) end,
    'batches', case when p ->> 'view' = 'approve' then (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'kind', b.kind, 'status', b.status, 'asked_at', b.asked_at, 'asked_by', (select name from app.staff where id = b.asked_by), 'decided_at', b.decided_at, 'decided_by', (select name from app.staff where id = b.decided_by), 'why', b.why,
        'companies', (select count(distinct m.prospect_id) from app.outreach_message m where m.batch_id = b.id),
        'people', case when b.status = 'waiting' then (select coalesce(jsonb_agg(app.outreach_row(o) || jsonb_build_object('messages', app.outreach_messages(o.id, b.id)) order by o.company, o.id), '[]'::jsonb) from app.outreach_prospect o where o.batch_id = b.id and o.status = 'asked') end) order by (b.status = 'waiting') desc, b.asked_at desc), '[]'::jsonb)
      from (select * from app.outreach_batch order by (status = 'waiting') desc, asked_at desc limit 50) b) end,
    'words', case when p ->> 'view' = 'words' then (select jsonb_agg(jsonb_build_object('kind', kind, 'step', step, 'subject', subject, 'body', body, 'updated_at', updated_at) order by kind desc, step) from app.outreach_words) end,
    'import', case when p ->> 'view' = 'add' then (select jsonb_agg(x - 'row' order by (x ->> 'line')::integer) from app.outreach_import i, jsonb_array_elements(i.rows) x where i.staff_id = app.staff_now()) end) $$;
create function app.outreach_get(p jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select app.outreach_row(o) || jsonb_build_object('state', app.outreach_state(), 'messages', app.outreach_messages(o.id, o.batch_id),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'what', e.what, 'by', (select name from app.staff where id = e.staff_id)) order by e.at desc, e.id desc), '[]'::jsonb) from app.outreach_event e where e.prospect_id = o.id))
  from app.outreach_prospect o where o.id = case when p ->> 'id' ~ '^[0-9a-f-]{36}$' then (p ->> 'id')::uuid end $$;

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:outreach_board', 'app.outreach_board', array['sales'], 'This is for Sales and administrators.'),
  ('staff_read:outreach_get', 'app.outreach_get', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_save', 'app.outreach_save', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_import_look', 'app.outreach_import_look', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_import_add', 'app.outreach_import_add', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_ask', 'app.outreach_ask', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_stop', 'app.outreach_stop', array['sales'], 'This is for Sales and administrators.'),
  ('staff_do:outreach_again', 'app.outreach_again', array['sales'], 'This is for Sales and administrators.'),
  ('admin_do:outreach_decide', 'app.outreach_decide', null, null),
  ('admin_do:outreach_leave_out', 'app.outreach_leave_out', null, null),
  ('admin_do:outreach_words_save', 'app.outreach_words_save', null, null);

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname like 'outreach\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.outreach_tick(timestamptz) to service_role;

update app.schema_marker set version = 178, applied_at = now();

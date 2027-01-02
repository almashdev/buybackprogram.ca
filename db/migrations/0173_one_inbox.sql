-- 0173: one inbox for Sales and Admin (chats, emails, forms, messages on a sale), with mail we set aside; slow staff pages; failed jobs stay visible.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- "thanks", "ok": nobody waits for an answer to it
create function app.message_is_closing(p_body text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select lower(regexp_replace(coalesce(p_body, ''), '[^[:alnum:]]+', ' ', 'g')) ~
    '^ *((ok|okay|k|kk|alright|all right|great|perfect|cool|awesome|got it|sounds good|no problem|thanks|thank you|thank u|thx|ty|so much|a lot|very much|will do|bye|have a (good|great|nice) (day|night|one)) *)+$'
$$;

-- One inbox for staff (kit inbox, REQ-150): website chat, email, texts and contact forms of one person in one conversation, who waits for
-- an answer on top, linked to the customer and the record. It is a VIEW over the messages a business already keeps, plus what is missing:
-- to whom a conversation belongs, who has it, whether it was read or needs no answer (app.inbox_state), and the words of emails staff send.
-- From the kit (sql/inbox.sql.tmpl); what is ours is written below it.
--
-- Who it belongs to. An address somebody typed, or an email that proves nothing, never opens a customer by itself: it is only suggested, and
-- a person says yes. Sure by itself: an email the mail server vouches for, and an answer, from the address we wrote to, to an email of ours.
-- Linking sends nothing, is written to the audit log and can be undone.
--
-- A conversation (conv) is chat:<id>, mail:<hash of the address> (mailx: when the address is not proven), lead:<id>, text:<id>, or the key of
-- a person for emails sent from a customer's page. Never an address in a key: keys stand in page addresses.
create table app.inbox_state (
  conv        text primary key check (length(conv) between 1 and 120),
  link_to     text check (length(link_to) between 1 and 120),
  linked_by   uuid references app.staff (id) on delete set null,
  linked_at   timestamptz,
  apart       boolean not null default false,
  assigned_to uuid references app.staff (id) on delete set null,
  done_at     timestamptz,
  done_by     uuid references app.staff (id) on delete set null,
  read_at     timestamptz
);
create index inbox_state_link on app.inbox_state (link_to) where link_to is not null;
create index inbox_state_linked_by on app.inbox_state (linked_by);
create index inbox_state_assigned on app.inbox_state (assigned_to);
create index inbox_state_done_by on app.inbox_state (done_by);
alter table app.inbox_state enable row level security;
revoke all on app.inbox_state from public, anon, authenticated;

-- who waits, for the number in the menu: one row for each lead (or none) in a thread, of threads where somebody waits. Made again every
-- minute by app.reply_watch and after each answer, so no page has to build the inbox for a number
create table app.inbox_wait (key text not null, lead text not null default '', in_at timestamptz, out_at timestamptz, primary key (key, lead));
alter table app.inbox_wait enable row level security;
revoke all on app.inbox_wait from public, anon, authenticated;

-- a large inbox (over app._inbox_big() conversations) is read from here, not built for every look: the rows of app._inbox_all, with whom a
-- thread may belong to (guess), what each conversation was made of when it was read (sig), and when that was. app.inbox_minute keeps it and
-- a look at the list adds what came in since. A small inbox leaves it empty. Nobody writes here but the functions below
create type app.inbox_at as (key text, lead text, link text, apart boolean, assigned_to uuid, done_at timestamptz, conv text, channel text, name text, email text, phone text, in_at timestamptz, out_at timestamptz,
  last_at timestamptz, words text, ours_last boolean, seen_at timestamptz, aside boolean, sees text);
create table app.inbox_row (like app.inbox_at);
alter table app.inbox_row add column guess text;
create index inbox_row_key on app.inbox_row (key);
create index inbox_row_conv on app.inbox_row (conv);
create index inbox_row_newest on app.inbox_row (last_at desc nulls last);
create index inbox_row_aside on app.inbox_row (last_at desc nulls last) where aside;
create index inbox_row_guess on app.inbox_row (last_at desc nulls last) where guess is not null;
create index inbox_row_assigned on app.inbox_row (assigned_to) where assigned_to is not null;
create index inbox_row_sees on app.inbox_row (sees) where sees is not null;
create table app.inbox_sig (conv text primary key, sig bigint not null);
create table app.inbox_sync (one boolean primary key default true check (one), full_at timestamptz, ticked_at timestamptz);
insert into app.inbox_sync default values;
-- how many suggestions a person may see: counted once a minute, and again when one changes
create table app.inbox_links (staff uuid primary key references app.staff (id) on delete cascade, n integer not null, at timestamptz not null);
alter table app.inbox_links enable row level security;
alter table app.inbox_row enable row level security;
alter table app.inbox_sig enable row level security;
alter table app.inbox_sync enable row level security;
revoke all on app.inbox_row, app.inbox_sig, app.inbox_sync, app.inbox_links from public, anon, authenticated;

-- answers: the email of ours this one answers. automated: a machine sent it (an out of office answer). words: what they wrote now, without the quoted rest
-- every email is a row of app.inbound_email. The inbox reads it through app.inbound_mail, with the names the kit uses. An email on a sale is
-- not in it: its words are a message of the sale
alter table app.inbound_email add column answers uuid, add column automated boolean not null default false, add column words text check (length(words) <= 20000), add column proven boolean not null default false,
  add column person text, add column how text, add column filed_at timestamptz,
  add column conv text generated always as (case when proven then 'mail:' else 'mailx:' end || md5(from_address)) stored,
  -- system: the lead it was on is gone
  add column mail_status text generated always as (case when matched = 'set_aside' then 'set aside' when lead_id is null then 'system' else 'filed' end) stored;
create index inbound_email_conv on app.inbound_email (conv, created_at desc);
create index inbound_email_answers on app.inbound_email (answers) where answers is not null;
create view app.inbound_mail with (security_invoker = true) as select id, message_id, from_address, from_name, to_address, subject, body, created_at as received_at, lead_id, why, words, proven, answers, automated, person, how, filed_at, conv, mail_status as status, matched
  from app.inbound_email where matched in ('lead', 'new_lead', 'set_aside');
revoke all on app.inbound_mail from public, anon, authenticated, service_role;
alter table app.lead_email_sent add column outbox_id uuid, add column body text;
create index lead_email_sent_outbox on app.lead_email_sent (outbox_id) where outbox_id is not null;
create index if not exists notification_outbox_message on app.notification_outbox (message_id) where message_id is not null;

-- one row a source gives for a conversation. person: who it is, only when certain. parent: the conversation it belongs to (lead:<id>).
-- in_at: the newest message that wants an answer. out_at: the newest answer of a person. seen_at: read up to there. aside: not for a person
create type app.inbox_conv as (conv text, channel text, name text, email text, phone text, person text, parent text, in_at timestamptz, out_at timestamptz, last_at timestamptz,
  words text, ours_last boolean, seen_at timestamptz, aside boolean);
-- sees: the lead whose seller may read it. Also of an email that belongs to nobody yet, when it answers our email to one lead or comes from
-- the address of exactly one lead: then it is suggested like any other, but not shown to the other sellers
-- app.inbox_at, above, is the same with the key of its thread and what we keep about it. link: person (staff linked it) or sure (it joined by itself)
-- one message. sent: by us. note: only staff read it. state: a few words when it did not arrive
create type app.inbox_line as (conv text, at timestamptz, channel text, sent boolean, who text, subject text, body text, note boolean, state text);

-- the ids of one kind among conversations (or customers): lead, chat, text, customer
create function app._inbox_ids(p_convs text[], p_kind text) returns uuid[] language sql immutable set search_path = pg_catalog as $$ select coalesce(array_agg(split_part(c, ':', 2)::uuid), '{}') from unnest(p_convs) c where c ~ ('^' || p_kind || ':[0-9a-f]{8}-[0-9a-f-]{27}$') $$;

-- ---- the business writes these again, over its own tables (same signatures)
-- its contact forms (lead:<id>), texts and calls (text:<id>), one row each, and their messages. person only when it is certain: staff or the
-- signed-in customer set that number or made that request, or the form itself made the customer. What a visitor typed is never enough:
-- leave person empty, and the address or number is suggested by app._inbox_people
-- p_convs: only these conversations, null for all. Read no more than asked: an answer reads one thread, not the whole inbox. What it gives is
-- the same whoever asks: a large inbox keeps it for everybody
create function app._inbox_own(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$ select null::app.inbox_conv where false $$;
-- which of them may belong to one of these customers or conversations (too many is fine, a missing one is not): the forms of a customer, the
-- texts from their number, the forms that repeat a form
create function app._inbox_own_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp as $$ select null::text where false $$;
create function app._inbox_own_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$ select null::app.inbox_line where false $$;
-- conversations that certainly belong to another one, for instance a chat and the lead that was made in it
create function app._inbox_joined() returns table (conv text, parent text) language sql stable set search_path = app, pg_temp as $$ select null::text, null::text where false $$;
-- a customer: label, email, phone, url (their page), records ([{label, status, url}], newest first, five at most). Null when there is none
create function app._inbox_card(p_person text) returns jsonb language sql stable set search_path = app, pg_temp as $$ select null::jsonb $$;
-- may this person read a conversation of this customer and this lead (either may be null)
create function app._inbox_sees(p_staff uuid, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.staff s where s.id = p_staff) $$;
-- and what was set aside (sign-in codes, bank notices, advertising) and belongs to nobody: for a business that keeps it from some roles
create function app._inbox_sees_aside(p_staff uuid) returns boolean language sql stable set search_path = app, pg_temp as $$ select true $$;
-- and answer it: p_what is chat, email, text or link
create function app._inbox_can(p_staff uuid, p_what text, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$ select app._inbox_sees(p_staff, p_person, p_lead) $$;
-- customers and leads by name, address or number: key is the key of the person, or lead:<id>
create function app._inbox_find(p_text text) returns table (key text, label text, detail text) language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text where false $$;
-- every customer with their address (small letters) and number: an address or number one of them has is suggested, never more
create function app._inbox_people() returns table (person text, email text, phone text) language sql stable set search_path = app, pg_temp as $$ select null::text, null::text, null::text where false $$;
-- what a customer did or what happened to them, newest first, 60 at most, before p_before. kind: site, update (title is the code of
-- the email or notice) or work
create function app._inbox_events(p_person text, p_before timestamptz) returns table (at timestamptz, kind text, title text, detail text, url text)
language sql stable set search_path = app, pg_temp as $$ select null::timestamptz, null::text, null::text, null::text, null::text where false $$;
-- send a text in a text conversation, by the text path the business has
create function app._inbox_text(p_staff uuid, p_conv text, p_body text) returns void language plpgsql set search_path = app, pg_temp as $$ begin raise exception 'Texts are not set up here.' using errcode = 'P0001'; end $$;
-- somebody who may answer opened these conversations: for a business that marks its texts read
create function app._inbox_opened(p_staff uuid, p_convs text[]) returns void language sql set search_path = app, pg_temp as $$ select $$;
-- a lead was answered from the inbox by another way than an email to the lead. Change the lead only: where a trigger on the lead closes its
-- To do, a second update of app.todo in the same statement fails with "tuple to be updated was already modified"
create function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language sql set search_path = app, pg_temp as $$ select $$;
-- somebody took a conversation with this lead, gave it back, or said it needs no answer. p_do: take, release, done or undone. Call your own
-- functions for a lead: take and release set its owner by the rules of the Leads page (a lead a colleague holds is refused, which undoes the
-- whole step); done ends its waiting everywhere, undone brings it back. Act only on a lead that is open: every lead of the conversation comes by
create function app._inbox_lead_do(p_staff uuid, p_lead text, p_do text) returns void language sql set search_path = app, pg_temp as $$ select $$;
-- a business with its own chat tables writes these six again
create function app._inbox_chats_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp as $$ select 'chat:' || c.id from app.chat c where c.lead_id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[]) or c.seller_id = any ((select app._inbox_ids(p_convs, 'seller'))::uuid[]) $$;
-- chats with a message since then
create function app._inbox_chats_since(p_since timestamptz) returns setof text language sql stable set search_path = app, pg_temp as $$ select 'chat:' || c.id from app.chat c where c.last_at >= p_since $$;
-- a chat waits while a person is asked for, and after each message of a visitor whose chat somebody took. While it waits, what an agent wrote is no answer,
-- and the list shows the words of the visitor, not that the assistant passes it on
create function app._inbox_chats(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'chat:' || c.id, 'chat', nullif(btrim(c.contact_name), ''), nullif(lower(btrim(c.email)), ''), null::text, 'seller:' || s.id, 'lead:' || c.lead_id,
      case when c.status = 'waiting' then greatest(m.asked, c.waiting_since) when c.status = 'open' and c.owner_id is not null then m.asked end, m.answered, m.newest, l.body, l.sender <> 'visitor', c.seen_at, false
    from app.chat c left join app.seller s on s.id = c.seller_id and s.deleted_at is null
    cross join lateral (select bool_or(x.sender = 'visitor') as wrote, max(x.at) as newest, max(case when x.sender = 'visitor' then case when not app.message_is_closing(x.body) then x.at end end) as asked,
        max(x.at) filter (where x.sender = 'staff' and not (c.status = 'waiting' and app.staff_is_agent(x.staff_id))) as answered from app.chat_message x where x.chat_id = c.id) m
    cross join lateral (select x.body, x.sender from app.chat_message x where x.chat_id = c.id order by c.status = 'waiting' and x.sender = 'bot', x.id desc limit 1) l
   where m.wrote and (p_convs is null or c.id = any ((select app._inbox_ids(p_convs, 'chat'))::uuid[])) $$;
create function app._inbox_chat_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  select 'chat:' || m.chat_id, m.at, 'chat', m.sender <> 'visitor', case m.sender when 'staff' then app.first_name(s.name) when 'bot' then 'Assistant' end, null::text, m.body, false, null::text
    from app.chat_message m left join app.staff s on s.id = m.staff_id where m.chat_id = any (app._inbox_ids(p_convs, 'chat')) $$;
create function app._inbox_chat_read(p_staff uuid, p_chat text) returns void language sql set search_path = app, pg_temp as $$ select app.chat_get(jsonb_build_object('id', p_chat)) $$;
-- p_do: reply, take, release, done or undone. An answer opens a closed chat again when it can still reach the visitor. Take also takes it from a colleague.
-- done: p_body is the time they read up to. The chat stays open and theirs, and what the visitor writes later waits again
create function app._inbox_chat_do(p_staff uuid, p_chat text, p_do text, p_body text) returns void language plpgsql set search_path = app, pg_temp as $$
declare c app.chat;
begin
  select * into c from app.chat where id = p_chat::uuid for update;
  if p_do = 'take' then update app.chat set owner_id = p_staff where id = c.id and status <> 'closed'; return; end if;
  if p_do = 'release' then update app.chat set owner_id = null where id = c.id and owner_id = p_staff; return; end if;
  if p_do = 'done' then perform app._inbox_settle(p_staff, 'chat:' || c.id, p_body::timestamptz); return; end if;
  if p_do = 'undone' then
    update app.chat set status = 'waiting', waiting_since = m.at from (select max(x.at) as at from app.chat_message x where x.chat_id = c.id and x.sender = 'visitor' and not app.message_is_closing(x.body) and x.at > coalesce((select max(y.at) from app.chat_message y where y.chat_id = c.id and y.sender = 'staff'), '-infinity')) m
      where chat.id = c.id and chat.status = 'open' and m.at is not null;
    return;
  end if;
  if c.status = 'closed' then
    if c.channel = 'site' and c.email is null then raise exception 'This chat is closed and the visitor left no email address. An answer would not arrive.' using errcode = 'P0001'; end if;
    update app.chat set status = 'open', closed_at = null where id = c.id;
  end if;
  perform app.chat_reply(jsonb_build_object('id', c.id, 'body', p_body));
end $$;

-- ---- what the kit knows itself
create function app._inbox_sent_conv(p_id text) returns text language sql immutable set search_path = pg_catalog as $$ select case when p_id like 'inbox:%' then substr(p_id, 7) else 'lead:' || p_id end $$;
create function app._inbox_is_person(p_key text) returns boolean language sql immutable set search_path = pg_catalog as $$ select p_key !~ '^(chat|mailx?|lead|text|sale):' $$;

-- an agent of the business keeps to its own tools: it does nothing here, and its emails to leads are not taken for a person's
create function app._inbox_agent(p_staff uuid) returns boolean language plpgsql stable set search_path = app, pg_temp as $$
declare v boolean := false;
begin
  if to_regclass('app.agent_role') is not null then execute 'select exists (select 1 from app.agent_role where staff_id = $1)' into v using p_staff; end if;
  return v;
end $$;

-- what lead_email_sent calls these conversations
create function app._inbox_sent_ids(p_convs text[]) returns text[] language sql immutable set search_path = pg_catalog as $$ select array_agg(case when c like 'lead:%' then substr(c, 6) else 'inbox:' || c end) from unnest(p_convs) c $$;
-- the emails that carried an answer in one of these chats: the key names the message
create function app._inbox_chat_sent(p_convs text[]) returns setof uuid language sql stable set search_path = app, pg_temp as $$
  select o.id from app.chat_message cm join app.notification_outbox o on o.dedupe_key = 'chat_reply:' || cm.id where cm.chat_id = any ((select app._inbox_ids(p_convs, 'chat'))::uuid[]) and cm.sender = 'staff' $$;

-- jit = off: these read a few rows many ways, and compiling the plan costs more than running it
-- where an email is. An answer from the address we wrote to is in the conversation we wrote in (the lead, the chat, the customer), so what
-- belongs to one lead is never shown with another lead of the same address. Every other email is under its address.
-- parent: an email to an unproven address was answered from it
-- sent: the conversation our email was in, whoever answers it. p_convs: those that are in one of these or answer it
-- A business that makes a lead of every email (mail-answer): an email is in its own lead, but an answer to us is where our email was
create function app._inbox_mails(p_convs text[] default null) returns table (id uuid, home text, parent text, sent text) language sql stable set search_path = app, pg_temp set jit = off as $$
  select h.id, case when h.ours and h.sent !~ '^mailx?:' then h.sent when h.lead_id is not null and not (h.ours and h.sent is not null) then 'lead:' || h.lead_id else h.conv end,
      case when h.ours and h.sent ~ '^mailx?:' and h.sent <> h.conv then h.sent end, coalesce(h.sent, 'lead:' || h.lead_id)
    from (select m.id, m.conv, m.lead_id, m.proven and lower(btrim(o.to_address)) = m.from_address as ours,
        -- an answer to a chat goes by email when the visitor left: dedupe_key names the message (chat_reply:<id of the message>)
        case when o.id is not null then coalesce(
          (select app._inbox_sent_conv(s.lead_id) from app.lead_email_sent s where s.outbox_id = o.id and (s.lead_id like 'inbox:%' or exists (select 1 from app.lead l where l.id = case when s.lead_id ~ '^[0-9a-f-]{36}$' then s.lead_id::uuid end)) limit 1),
          case when to_jsonb(o) ->> 'dedupe_key' like 'chat\_reply:%' then (select 'chat:' || cm.chat_id from app.chat_message cm where cm.id::text = split_part(o.dedupe_key, ':', 2)) end) end as sent
      from (select x.* from app.inbound_mail x where p_convs is null
          union all select x.* from app.inbound_mail x where p_convs is not null and x.id in (
            select y.id from app.inbound_mail y where y.conv = any (p_convs) union select y.id from app.inbound_mail y where y.person = any (p_convs)
            union select y.id from app.inbound_mail y where y.lead_id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[])
            union select y.id from app.lead_email_sent s join app.inbound_mail y on y.answers = s.outbox_id where s.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[])
            union select y.id from app._inbox_chat_sent(p_convs) z(id) join app.inbound_mail y on y.answers = z.id)) m
      left join app.notification_outbox o on o.id = m.answers
      offset 0) h $$;

create function app._inbox_raw(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp set jit = off as $$
  with own as materialized (select * from app._inbox_own(p_convs))
  select * from app._inbox_chats(p_convs) union all select * from own
  -- emails to us. An unproven address is proven by an answer that came from it to an email we sent there
  union all
  select x.home, 'email', max(m.from_name), (array_agg(m.from_address order by m.received_at desc))[1], null, coalesce((array_agg(m.person order by m.filed_at desc) filter (where m.person is not null and m.how = 'by a person'))[1],
        (array_agg(m.person order by m.received_at desc) filter (where m.person is not null and m.how in ('address', 'number') and (m.proven or p.ok)))[1]),
      max(x.parent), max(case when m.status in ('waiting', 'filed') and m.lead_id is null and not m.automated then case when not app.message_is_closing(coalesce(m.words, m.body)) then m.received_at end end),
      null, max(m.received_at), (array_agg(coalesce(nullif(btrim(m.words), ''), nullif(btrim(m.body), ''), m.subject) order by m.received_at desc))[1], false, null, bool_and(m.status in ('system', 'set aside'))
    from app._inbox_mails(p_convs) x cross join lateral (select y.* from app.inbound_mail y where y.id = x.id offset 0) m
    left join lateral (select true as ok from app.inbound_mail x join app.lead_email_sent s on s.outbox_id = x.answers where not m.proven and m.person is not null and m.how in ('address', 'number') and x.conv = 'mail:' || substr(m.conv, 7) and s.lead_id = 'inbox:' || m.conv limit 1) p on true
   where p_convs is null or x.home = any (p_convs) group by x.home
  -- emails staff sent. A lead that is gone is not a conversation
  union all
  select app._inbox_sent_conv(s.lead_id), 'email', null, null, null, null, null, null, max(s.sent_at), max(s.sent_at), (array_agg(coalesce(s.body, s.subject) order by s.sent_at desc))[1], true, null, false
    from (select x.* from app.lead_email_sent x where p_convs is null union all select x.* from app.lead_email_sent x where p_convs is not null and x.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[])) s
   where s.lead_id like 'inbox:%' or 'lead:' || s.lead_id in (select o.conv from own o) group by s.lead_id $$;

-- every conversation with the key of its thread: the person, or the conversation it belongs to, or itself. p_convs: as above, with what they belong to
create function app._inbox_all(p_convs text[] default null) returns setof app.inbox_at language sql stable set search_path = app, pg_temp set jit = off as $$
  with recursive raw as materialized (select * from app._inbox_raw(p_convs)),
  mails as materialized (select x.home, x.sent, m.from_address, case when m.matched = 'new_lead' then 'lead:' || m.lead_id end as made from app._inbox_mails(p_convs) x cross join lateral (select y.from_address, y.lead_id, y.matched from app.inbound_mail y where y.id = x.id offset 0) m where p_convs is null or x.home = any (p_convs)),
  -- the lead an email became belongs to the conversation the email is in
  made as materialized (select m.made as conv, min(m.home) filter (where m.home <> m.made) as home from mails m where m.made is not null group by 1),
  one as materialized (
    select c.conv, coalesce(s.apart, false) as apart, s.link_to, s.assigned_to, s.done_at, s.read_at, d.conv is not null as made,
        coalesce(case when app._inbox_is_person(s.link_to) then s.link_to end, case when split_part(c.conv, ':', 1) not in ('chat', 'mail', 'mailx', 'lead', 'text') and app._inbox_is_person(c.conv) then c.conv end, case when s.apart is not true and s.link_to is null then c.person end) as person,
        coalesce(case when s.link_to like 'lead:%' then s.link_to end, case when s.apart is not true then coalesce(c.parent, d.home, j.parent) end) as parent
      from (select r.conv, max(r.person) as person, max(r.parent) as parent from raw r group by r.conv) c
      left join app.inbox_state s on s.conv = c.conv left join made d on d.conv = c.conv left join (select x.conv, max(x.parent) as parent from app._inbox_joined() x group by 1) j on j.conv = c.conv),
  -- from each conversation up to the person, or to the one that belongs to nobody
  up as (
    select o.conv as start, o.conv, o.person, o.parent, o.made, array[o.conv] as way from one o where o.person is null and o.parent is not null
    union all select u.start, o.conv, o.person, o.parent, o.made, u.way || o.conv from up u join one o on o.conv = u.parent where u.person is null and o.conv <> all (u.way) and cardinality(u.way) < 50),
  -- lead: whose it is. A lead an email became and that belongs to an older one has the seller of the older one
  k as materialized (
    select o.*, coalesce(o.person, o.conv) as key, case when o.conv like 'lead:%' then substr(o.conv, 6) end as lead, o.person is not null as known from one o where o.person is not null or o.parent is null
    union all select o.*, t.key, t.lead, t.known from one o join (select u.start, (array_agg(coalesce(u.person, u.conv) order by cardinality(u.way) desc))[1] as key, bool_or(u.person is not null) as known,
        substr(coalesce((array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%' and not (u.made and u.parent is not null)))[1], (array_agg(u.conv order by cardinality(u.way)) filter (where u.conv like 'lead:%'))[1]), 6) as lead
      from up u group by u.start) t on t.start = o.conv),
  answers as (select m.home, min(k.lead) as lead from mails m join k on k.conv = m.sent where m.sent <> m.home and k.lead is not null group by 1 having min(k.lead) = max(k.lead)),
  -- a form that repeats another is the same lead
  addresses as (select m.home, min(w.lead) as lead from (select distinct home, from_address from mails where home ~ '^mailx?:') m join app.lead l on lower(btrim(l.email)) = m.from_address join k on k.conv = 'lead:' || l.id
      cross join lateral (select case when k.parent like 'lead:%' then substr(k.parent, 6) else k.lead end as lead) w
    group by 1 having min(w.lead) = max(w.lead))
  select k.key, k.lead, case when k.link_to is not null then 'person' when k.key <> k.conv then 'sure' end, k.apart, k.assigned_to, k.done_at, r.conv, r.channel, r.name, r.email, r.phone, r.in_at, r.out_at, r.last_at, r.words, r.ours_last,
      greatest(r.seen_at, k.read_at), coalesce(r.aside, false),
      coalesce(case when k.made and 'lead:' || k.lead = k.conv then n.lead end, k.lead, n.lead, case when not k.known then d.lead end)
    from raw r join k on k.conv = r.conv left join answers n on n.home = r.conv left join addresses d on d.home = r.conv $$;

-- one thread, read without the others: from a conversation to all it may belong to and all that may belong to it, until nothing is added
create function app._inbox_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp set jit = off as $$
  select unnest(array[r.person, r.parent]) from app._inbox_raw(p_convs) r
  union select unnest(array[s.conv, s.link_to]) from app.inbox_state s where s.conv = any (p_convs) or s.link_to = any (p_convs)
  union select unnest(array[j.conv, j.parent]) from app._inbox_joined() j where j.conv = any (p_convs) or j.parent = any (p_convs)
  union select * from app._inbox_chats_near(p_convs) union select * from app._inbox_own_near(p_convs)
  union select unnest(array[x.home, x.sent, 'lead:' || m.lead_id]) from app._inbox_mails(p_convs) x cross join lateral (select y.person, y.lead_id from app.inbound_mail y where y.id = x.id offset 0) m where x.home = any (p_convs) or x.sent = any (p_convs) or m.person = any (p_convs) or 'lead:' || m.lead_id = any (p_convs)
  union select 'lead:' || l.id from app.inbound_mail m join app.lead l on lower(btrim(l.email)) = m.from_address where m.conv = any (p_convs) $$;
create index if not exists inbox_lead_email on app.lead (lower(btrim(email)));
create function app._inbox_thread(p_conv text) returns setof app.inbox_at language plpgsql stable set search_path = app, pg_temp set jit = off as $$
declare v_all text[] := array[p_conv]; v_new text[] := v_all;
begin
  for i in 1..8 loop
    select array_agg(distinct n) into v_new from app._inbox_near(v_new) n where n <> all (v_all);
    exit when v_new is null;
    v_all := v_all || v_new;
  end loop;
  return query with a as materialized (select * from app._inbox_all(v_all)) select a.* from a where a.key = coalesce((select min(x.key) from a x where x.conv = p_conv), p_conv);
end $$;

-- one row a thread, of what this person may read. p_rows: of these conversations
create function app._inbox_threads(p_staff uuid, p_rows app.inbox_at[]) returns table (key text, lead text, channels text[], name text, email text, phone text, last_at timestamptz, words text, ours_last boolean,
  waits boolean, since timestamptz, unread boolean, assigned_to uuid, apart boolean, aside boolean)
language sql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
  -- who may read it is asked once for each customer and lead, not for each row
  with r as materialized (select a.*, k.person from unnest(p_rows) a join (select q.key, case when app._inbox_is_person(q.key) then q.key end as person from (select distinct x.key from unnest(p_rows) x) q) k on k.key = a.key),
  v as materialized (select coalesce(q.person, '') as person, coalesce(q.sees, '') as sees from (select distinct x.person, x.sees from r x) q where app._inbox_sees(p_staff, q.person, q.sees))
  select t.key, t.lead, t.channels, t.name, t.email, t.phone, t.last_at, t.words, t.ours_last, w.waits, case when w.waits then t.in_at end, w.waits and t.in_at > coalesce(t.seen_at, '-infinity'), t.assigned_to, t.apart, t.aside
    from (select a.key, max(a.lead) as lead, array_agg(distinct a.channel) as channels, (array_agg(a.name order by a.last_at desc) filter (where a.name is not null))[1] as name,
              (array_agg(a.email order by a.last_at desc) filter (where a.email is not null))[1] as email, (array_agg(a.phone order by a.last_at desc) filter (where a.phone is not null))[1] as phone,
              max(a.last_at) as last_at, (array_agg(a.words order by a.last_at desc))[1] as words, (array_agg(a.ours_last order by a.last_at desc))[1] as ours_last, max(a.in_at) as in_at, max(a.out_at) as out_at, max(a.done_at) as done_at,
              max(a.seen_at) as seen_at, (array_agg(a.assigned_to) filter (where a.assigned_to is not null))[1] as assigned_to, bool_or(a.apart) as apart, bool_and(a.aside) as aside
            from r a join v on v.person = coalesce(a.person, '') and v.sees = coalesce(a.sees, '')
             where not a.aside or a.sees is not null or a.person is not null or (select app._inbox_sees_aside(p_staff)) group by a.key) t
    cross join lateral (select t.in_at is not null and t.in_at > coalesce(greatest(t.out_at, t.done_at), '-infinity') as waits) w $$;

-- whom a thread of nobody may belong to: an answer from another address than we wrote to, or the address or number they gave
create function app._inbox_digits(p text) returns text language sql immutable set search_path = pg_catalog as $$ select case when length(d) >= 10 then right(d, 10) end from regexp_replace(p, '\D', '', 'g') d $$;
create function app._inbox_guesses(p_rows app.inbox_at[]) returns table (key text, person text) language sql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
  with a as materialized (select x.key, x.email, app._inbox_digits(x.phone) as phone, x.apart from unnest(p_rows) x where not x.aside and x.last_at > now() - interval '60 days' and not app._inbox_is_person(x.key)),
  o as materialized (select a.key from a group by a.key having not bool_or(a.apart)),
  p as materialized (select * from app._inbox_people() where exists (select 1 from a where a.email is not null or a.phone is not null)),
  e as (select p.email, min(p.person) as person from p where p.email is not null group by 1 having min(p.person) = max(p.person)),
  n as (select app._inbox_digits(p.phone) as phone, min(p.person) as person from p where p.phone is not null and exists (select 1 from a where a.phone is not null) group by 1 having min(p.person) = max(p.person)),
  -- of a few threads only their emails are read
  w as materialized (select distinct x.home as conv, x.sent from app._inbox_mails((select case when count(*) <= 100 then coalesce(array_agg(o.key), '{}') end from o)) x where x.parent is null and x.sent <> x.home and x.home in (select o.key from o)),
  f as materialized (select y.conv, min(y.key) as key from unnest(p_rows) y where y.conv in (select w.sent from w) group by 1),
  -- what we answered is not among these rows: looked up, once each, when it is a conversation of the inbox at all
  m as materialized (select coalesce(array_agg(distinct w.sent), '{}') as convs from w where w.sent not in (select f.conv from f)),
  z as materialized (select q.conv, (select min(y.key) from app._inbox_thread(q.conv) y) as key from (select distinct x.conv from m cross join lateral app._inbox_raw(m.convs) x where m.convs <> '{}' and x.conv = any (m.convs)) q),
  r as (select k.conv, min(k.key) as key from (select w.conv, coalesce(f.key, z.key) as key from w left join f on f.conv = w.sent left join z on z.conv = w.sent) k where app._inbox_is_person(k.key) or k.key like 'lead:%' group by 1)
  select o.key, coalesce(min(r.key), min(e.person), min(n.person)) from o join a using (key) left join r on r.conv = o.key left join e on e.email = a.email left join n on n.phone = a.phone group by o.key
  having coalesce(min(r.key), min(e.person), min(n.person)) is not null $$;

create function app._inbox_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  select * from app._inbox_chat_lines(p_convs) union all select * from app._inbox_own_lines(p_convs)
  union all select x.home, m.received_at, 'email', false, m.from_name, m.subject, coalesce(nullif(btrim(m.words), ''), m.body), false, case when m.status in ('system', 'set aside') then 'Set aside' end from app._inbox_mails(p_convs) x cross join lateral (select y.* from app.inbound_mail y where y.id = x.id offset 0) m where x.home = any (p_convs)
  union all select app._inbox_sent_conv(s.lead_id), s.sent_at, 'email', true, split_part(t.name, ' ', 1), s.subject, coalesce(s.body, ''), false, case o.status when 'failed' then 'Did not arrive' when 'suppressed' then 'Not sent' when 'queued' then 'On its way' end
    from app.lead_email_sent s left join app.staff t on t.id = s.staff_id left join app.notification_outbox o on o.id = s.outbox_id
   where s.lead_id = any ((select app._inbox_sent_ids(p_convs))::text[]) $$;

-- where an email in this conversation goes: a customer to their own address, a lead to the one on the lead, all else to who wrote last
create function app._inbox_to(p_conv text, p_rows app.inbox_at[]) returns text language sql stable set search_path = app, pg_temp as $$
  select lower(btrim(case when app._inbox_is_person(p_conv) then app._inbox_card(p_conv) ->> 'email' else (select r.email from unnest(p_rows) r where r.conv = p_conv and r.email is not null
    order by p_conv like 'lead:%' and r.channel = 'form' desc, r.channel = 'email' desc, r.last_at desc limit 1) end)) $$;

-- the ways this thread can be answered: [{channel, id, to}]. Email: id is what app.lead_email_send takes, in the conversation they
-- wrote in last with an address (an email, a form or a chat), and last the address of the customer. Our own messages never decide it
create function app._inbox_ways(p_staff uuid, p_key text, p_rows app.inbox_at[]) returns jsonb language sql stable set search_path = app, pg_temp as $$
  with a as materialized (select x.*, case when app._inbox_is_person(x.key) then x.key end as person from unnest(p_rows) x where x.key = p_key),
  w as (
    (select 'chat' as channel, substr(a.conv, 6) as id, null::text as "to", a.last_at from a where a.channel = 'chat' and app._inbox_can(p_staff, 'chat', a.person, a.lead) order by a.last_at desc limit 1)
    union all (select 'text', a.conv, a.phone, a.last_at from a where a.channel = 'text' and app._inbox_can(p_staff, 'text', a.person, a.lead) order by a.last_at desc limit 1)
    union all (select 'email', case when e.conv like 'lead:%' then substr(e.conv, 6) else 'inbox:' || e.conv end, t."to", e.last_at from (
        select a.conv, a.last_at, case when a.channel = 'email' then 1 else 2 end as n, case when a.channel = 'email' then a.last_at else coalesce(a.in_at, a.last_at) end as wrote_at from a where a.email is not null and app._inbox_can(p_staff, 'email', a.person, a.lead)
        union all select p_key, null, 3, null where app._inbox_is_person(p_key) and app._inbox_can(p_staff, 'email', p_key, null)) e
      cross join lateral (select app._inbox_to(e.conv, p_rows) as "to") t where t."to" is not null order by e.wrote_at desc nulls last, e.n limit 1))
  select coalesce(jsonb_agg(jsonb_build_object('channel', w.channel, 'id', w.id, 'to', w."to") order by w.last_at desc nulls last), '[]') from w $$;

-- may they take it, give it back or say it needs no answer (p_do: take, release, done or undone): who may answer it. Where there is no way to
-- answer, because we have no address, who could write to them if there were one. To read it, or to link it, is not enough
create function app._inbox_may(p_staff uuid, p_do text, p_key text, p_rows app.inbox_at[]) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app._inbox_ways(p_staff, p_key, p_rows) <> '[]' or coalesce((select bool_and(a.channel <> 'chat' and a.email is null) and bool_or(app._inbox_can(p_staff, 'email', case when app._inbox_is_person(a.key) then a.key end, a.lead))
    from unnest(p_rows) a where a.key = p_key), false) $$;

create function app._inbox_row(t record) returns jsonb language plpgsql stable set search_path = app, pg_temp as $$
declare v_card jsonb := case when app._inbox_is_person(t.key) then app._inbox_card(t.key) end;
begin
  return jsonb_build_object('c', t.key, 'name', coalesce(v_card ->> 'label', t.name, t.email, t.phone), 'channels', t.channels, 'words', left(btrim(regexp_replace(coalesce(t.words, ''), '\s+', ' ', 'g')), 160), 'ours', coalesce(t.ours_last, false), 'at', t.last_at,
    'waits', t.waits, 'since', t.since, 'unread', t.unread, 'linked', v_card is not null, 'with', (select split_part(s.name, ' ', 1) from app.staff s where s.id = t.assigned_to));
end $$;

-- the rows come from arrays, whose size the planner does not know: without this it compares every row with every other
-- p_link: how many have a suggestion, of a large inbox, where p_rows are only the threads this look may show and the suggestions are kept
create function app._inbox_list(p_staff uuid, p_tab text, p_q text, p_from int, p_rows app.inbox_at[], p_link int default null) returns jsonb language plpgsql stable set search_path = app, pg_temp set jit = off set enable_nestloop = off as $$
begin
  return (
    with h as materialized (select x.*, x.assigned_to is not distinct from p_staff and x.assigned_to is not null as mine from app._inbox_threads(p_staff, p_rows) x),
    g as materialized (select x.key, x.person from app._inbox_guesses(case when p_link is null then p_rows end) x join h on h.key = x.key
      union all select h.key, min(x.guess) from h join app.inbox_row x on x.key = h.key where p_link is not null and x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q)) group by 1),
    f as materialized (select f.key from app._inbox_find(p_q) f where p_q is not null),
    s as (select h.*, g.person as guess from h left join g on g.key = h.key
      where case when p_q is not null then h.key in (select f.key from f) or lower(concat_ws(' ', h.name, h.email, h.phone, h.words)) like '%' || replace(replace(p_q, '\', '\\'), '%', '\%') || '%'
        else case p_tab when 'waiting' then h.waits when 'mine' then h.mine when 'link' then g.person is not null when 'aside' then h.aside else not h.aside end end
      order by h.waits desc, h.last_at desc nulls last, h.key offset p_from limit 51)
    select jsonb_build_object('rows', (select coalesce(jsonb_agg(app._inbox_row(x) || jsonb_build_object('guess', coalesce(app._inbox_card(x.guess) ->> 'label', case when x.guess is not null then 'a lead' end)) order by x.waits desc, x.last_at desc nulls last, x.key), '[]') from (select * from s limit 50) x), 'more', (select count(*) > 50 from s),
      'counts', jsonb_build_object('waiting', (select count(*) from h where h.waits), 'mine', (select count(*) from h where h.mine and h.waits), 'link', coalesce(p_link, (select count(*) from g)))));
end $$;

-- ---- a large inbox. app.inbox_row holds it; a small one, or one whose minute job stopped, is built for each look as before
create function app._inbox_big() returns integer language sql immutable set search_path = pg_catalog as $$ select 2000 $$;
create function app._inbox_ready() returns boolean language sql stable set search_path = app, pg_temp as $$ select exists (select 1 from app.inbox_sync where full_at is not null and ticked_at > now() - interval '5 minutes') $$;
create function app._inbox_sigs(p_convs text[] default null) returns table (conv text, sig bigint) language sql stable set search_path = app, pg_temp set jit = off as $$ select r.conv, bit_xor(hash_record_extended(r, 0)) # count(*) from app._inbox_raw(p_convs) r group by r.conv $$;

-- these conversations changed: their threads, and all that depends on them, are read again
create function app._inbox_refresh(p_convs text[]) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_all text[]; v_new text[]; v_rows app.inbox_at[]; v_keys text[]; v_guess boolean;
begin
  perform pg_advisory_xact_lock(hashtext('app.inbox_wait'));
  select array_agg(distinct c) into v_all from (select unnest(p_convs) union select x.conv from app.inbox_row x where x.key in (select y.key from app.inbox_row y where y.conv = any (p_convs))) q(c) where c is not null;
  -- an email is for the seller of the lead with its address: also when that lead has another address now, or is gone
  select v_all || coalesce(array_agg(distinct x.conv), '{}') into v_all from app.inbox_row x where x.sees = any (select substr(c, 6) from unnest(v_all) c where c like 'lead:%') and x.conv <> all (v_all);
  v_new := v_all;
  while cardinality(v_all) <= 2000 loop
    select array_agg(distinct n) into v_new from (select * from app._inbox_near(v_new)
      -- an email from the address of one lead is for the seller of that lead
      union select m.conv from app.lead l join app.inbound_mail m on m.from_address = lower(btrim(l.email)) where l.id = any ((select app._inbox_ids(v_new, 'lead'))::uuid[])) x(n) where n <> all (v_all);
    exit when v_new is null;
    v_all := v_all || v_new;
  end loop;
  -- too many hang together: all of it again, by the next minute
  if v_new is not null then update app.inbox_sync set full_at = null where full_at is not null; return; end if;
  select array_agg(a) into v_rows from app._inbox_all(v_all) a;
  with d as (delete from app.inbox_row x where x.conv = any (v_all) returning x.key, x.guess) select array_agg(distinct d.key), count(d.guess) > 0 into v_keys, v_guess from d;
  insert into app.inbox_row select a.*, null from unnest(v_rows) a;
  update app.inbox_row x set guess = g.person from app._inbox_guesses(v_rows) g where x.key = g.key;
  if v_guess or found then delete from app.inbox_links where true; end if;
  delete from app.inbox_sig x where x.conv = any (v_all);
  insert into app.inbox_sig select g.conv, g.sig from app._inbox_sigs(v_all) g where g.conv = any (v_all);
  perform app._inbox_wait_fill(v_rows, (select array_agg(distinct k) from (select unnest(v_keys) union select a.key from unnest(v_rows) a) q(k)));
end $$;
-- all of it. Null: the inbox is small, nothing is kept
create function app._inbox_fill(p_rows app.inbox_at[]) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('app.inbox_wait'));
  delete from app.inbox_row where true;
  delete from app.inbox_sig where true;
  delete from app.inbox_links where true;
  if p_rows is not null then
    insert into app.inbox_row select a.*, g.person from unnest(p_rows) a left join app._inbox_guesses(p_rows) g on g.key = a.key;
    insert into app.inbox_sig select * from app._inbox_sigs();
  end if;
  update app.inbox_sync set full_at = case when p_rows is not null then now() end, ticked_at = now() where one;
end $$;
-- what came in since the last minute, and is not in yet
create function app._inbox_fresh() returns void language plpgsql set search_path = app, pg_temp as $$
declare v_since timestamptz := (select least(ticked_at, now()) - interval '1 minute' from app.inbox_sync); v_mails text[]; v_new text[];
begin
  select array_agg(distinct m.conv) into v_mails from app.inbound_mail m where m.received_at >= v_since or m.filed_at >= v_since;
  select array_agg(distinct c) into v_new from (select app._inbox_chats_since(v_since) union select o.conv from app._inbox_own() o where greatest(o.in_at, o.out_at, o.last_at) >= v_since
    union select x.home from app._inbox_mails(v_mails) x where v_mails is not null union select unnest(v_mails) union select app._inbox_sent_conv(s.lead_id) from app.lead_email_sent s where s.sent_at >= v_since) q(c);
  -- a flood is for the minute job
  if v_new is null or cardinality(v_new) > 500 then return; end if;
  select array_agg(n.conv) into v_new from app._inbox_sigs(v_new) n left join app.inbox_sig g on g.conv = n.conv where n.conv = any (v_new) and g.sig is distinct from n.sig;
  -- somebody else is at it: this look goes without
  if v_new is not null and pg_try_advisory_xact_lock(hashtext('app.inbox_wait')) then perform app._inbox_refresh(v_new); end if;
end $$;
-- one look at the list: who waits (app.inbox_wait) and the newest, as many as this page needs, and only those are put together
create function app._inbox_look(p_staff uuid, p_tab text, p_q text, p_from int) returns jsonb language plpgsql set search_path = app, pg_temp set jit = off as $$
declare v_rows app.inbox_at[]; v_keys text[]; v_cut timestamptz; v_seen int; v_need int := p_from + 51; v_limit int := greatest(200, (p_from + 51) * 3); v_link int;
begin
  select x.n into v_link from app.inbox_links x where x.staff = p_staff and x.at > now() - interval '1 minute';
  if v_link is null then
    with r as materialized (select distinct x.key, x.sees, x.aside from app.inbox_row x where x.guess is not null and (x.guess like 'lead:%' or x.guess in (select q.person from app._inbox_people() q))),
    v as materialized (select coalesce(q.sees, '') as sees from (select distinct r.sees from r) q where app._inbox_sees(p_staff, null, q.sees))
    select count(distinct r.key) into v_link from r join v on v.sees = coalesce(r.sees, '') where not r.aside or r.sees is not null or (select app._inbox_sees_aside(p_staff));
    insert into app.inbox_links values (p_staff, v_link, now()) on conflict (staff) do update set n = excluded.n, at = excluded.at;
  end if;
  if p_q is not null then select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) into v_rows from app.inbox_row x;
    return app._inbox_list(p_staff, p_tab, p_q, p_from, v_rows, v_link);
  end if;
  loop
    select array_agg(distinct q.key), min(q.last_at), count(*) into v_keys, v_cut, v_seen from (
      (select x.key, x.last_at from app.inbox_row x where p_tab not in ('waiting', 'mine', 'link', 'aside') order by x.last_at desc nulls last limit v_limit)
      union all (select x.key, x.last_at from app.inbox_row x where p_tab = 'link' and x.guess is not null order by x.last_at desc nulls last limit v_limit)
      union all (select x.key, x.last_at from app.inbox_row x where p_tab = 'aside' and x.aside order by x.last_at desc nulls last limit v_limit)) q;
    select array_agg(row(x.key, x.lead, x.link, x.apart, x.assigned_to, x.done_at, x.conv, x.channel, x.name, x.email, x.phone, x.in_at, x.out_at, x.last_at, x.words, x.ours_last, x.seen_at, x.aside, x.sees)::app.inbox_at) into v_rows
      from app.inbox_row x where x.key in (select unnest(v_keys) union select w.key from app.inbox_wait w union select y.key from app.inbox_row y where p_tab = 'mine' and y.assigned_to = p_staff);
    exit when v_seen < v_limit or (select count(*) from app._inbox_threads(p_staff, v_rows) t where t.last_at > v_cut and t.key = any (v_keys) and t.aside = (p_tab = 'aside')) >= v_need;
    v_limit := v_limit * 4;
  end loop;
  return app._inbox_list(p_staff, p_tab, null, p_from, v_rows, v_link);
end $$;

-- ---- what a door calls. p.what:
--   list     tab waiting, mine, link, all or aside; q; from. Who waits first, then newest first
--   thread   c (a thread or a conversation in it). Opening it marks it read for those who may answer
--   history  person (or c), only: message, site, update or work; before
--   find     q: a customer or a lead to link to
create function app.inbox_read(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_what text := coalesce(p ->> 'what', 'list'); v_tab text := coalesce(p ->> 'tab', 'waiting'); v_q text := nullif(lower(btrim(left(p ->> 'q', 80))), ''); v_from int := greatest(coalesce((p ->> 'from')::int, 0), 0);
  v_key text; v_person text; v_lead text; v_before timestamptz := coalesce((p ->> 'before')::timestamptz, 'infinity'); v_convs text[]; v_all app.inbox_at[]; v_guess text; v_ways jsonb; r record; t record;
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  if v_what = 'find' then
    if length(coalesce(v_q, '')) < 2 then return '[]'; end if;
    return (select coalesce(jsonb_agg(jsonb_build_object('key', f.key, 'label', f.label, 'detail', f.detail)), '[]') from (select x.* from app._inbox_find(v_q) x
      where app._inbox_sees(p_staff, case when x.key not like 'lead:%' then x.key end, case when x.key like 'lead:%' then substr(x.key, 6) end) limit 12) f);
  end if;
  if v_what = 'list' and app._inbox_ready() then
    perform app._inbox_fresh();
    if app._inbox_ready() then return app._inbox_look(p_staff, v_tab, v_q, v_from); end if;
  end if;
  if v_what = 'list' then
    select array_agg(a) into v_all from app._inbox_all() a;
    return app._inbox_list(p_staff, v_tab, v_q, v_from, v_all);
  end if;

  select array_agg(a), min(a.key) into v_all, v_key from app._inbox_thread(coalesce(p ->> 'c', p ->> 'person')) a;
  if v_key is null and v_what = 'history' and app._inbox_is_person(p ->> 'person') then v_key := p ->> 'person'; end if;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  select coalesce(array_agg(distinct a.conv), '{}'), max(a.lead) into v_convs, v_lead from unnest(v_all) a where app._inbox_sees(p_staff, v_person, a.sees) and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));
  if v_key is null or (v_convs = '{}' and not (v_what = 'history' and app._inbox_sees(p_staff, v_person, null))) then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;

  if v_what = 'history' then
    return (with e as (
        select l.at, 'message' as kind, l.channel, l.sent, l.who, l.subject as title, l.body as detail, null::text as url, l.note, l.state, l.conv from app._inbox_lines(v_convs) l where l.at < v_before and coalesce(p ->> 'only', 'message') = 'message'
        union all select x.at, x.kind, null, null, null, x.title, x.detail, x.url, false, null, null from app._inbox_events(v_person, v_before) x where x.at < v_before and x.kind = coalesce(p ->> 'only', x.kind)),
      s as (select * from e order by e.at desc limit 41)
      select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(x)) order by x.at desc), '[]') from (select * from s limit 40) x), 'more', (select count(*) > 40 from s)));
  elsif v_what <> 'thread' then raise exception 'There is no such list.' using errcode = '22023';
  end if;

  select x.* into t from app._inbox_threads(p_staff, v_all) x;
  v_ways := app._inbox_ways(p_staff, v_key, v_all);
  -- a person who only reads leaves it unread for those who answer
  if v_ways <> '[]' then
    insert into app.inbox_state as s (conv, read_at) select c, now() from unnest(v_convs) c on conflict (conv) do update set read_at = now();
    update app.inbox_row set seen_at = now() where conv = any (v_convs);
    for r in select substr(c, 6) as id from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_read(p_staff, r.id); end loop;
    perform app._inbox_opened(p_staff, v_convs);
  end if;
  select g.person into v_guess from app._inbox_guesses(v_all) g;
  return app._inbox_row(t) || jsonb_build_object('person', v_person, 'card', app._inbox_card(v_person), 'email', t.email, 'phone', t.phone, 'lead', v_lead, 'ways', v_ways, 'can_link', app._inbox_can(p_staff, 'link', v_person, v_lead),
    'can_take', app._inbox_may(p_staff, 'take', v_key, v_all), 'can_done', app._inbox_may(p_staff, 'done', v_key, v_all), 'mine', coalesce(t.assigned_to = p_staff, false),
    'guess', case when v_guess is not null then jsonb_build_object('key', v_guess, 'label', coalesce(app._inbox_card(v_guess) ->> 'label', 'this lead')) end,
    'parts', (select coalesce(jsonb_agg(jsonb_build_object('conv', q.conv, 'channel', q.channel, 'at', q.at, 'link', q.link) order by q.at desc), '[]') from (select a.conv, min(a.channel) as channel, max(a.last_at) as at, max(a.link) as link from unnest(v_all) a where a.conv = any (v_convs) group by a.conv) q),
    'lines', (select coalesce(jsonb_agg(jsonb_strip_nulls(to_jsonb(l)) order by l.at), '[]') from (select * from app._inbox_lines(v_convs) x order by x.at desc limit 200) l),
    'more', (select count(*) > 200 from app._inbox_lines(v_convs)));
end $$;

-- the number in the menu: the same as the list counts, from the few rows of who waits. p_keys: only these threads
create function app._inbox_wait_fill(p_rows app.inbox_at[], p_keys text[] default null) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('app.inbox_wait'));
  with g as materialized (select a.key, coalesce(a.sees, '') as lead, max(a.in_at) as in_at, greatest(max(a.out_at), max(a.done_at)) as out_at from unnest(p_rows) a group by 1, 2),
  n as materialized (select g.* from g where g.key in (select w.key from g w where w.in_at > coalesce(w.out_at, '-infinity'))),
  d as (delete from app.inbox_wait x where (p_keys is null or x.key = any (p_keys)) and not exists (select 1 from n where n.key = x.key and n.lead = x.lead))
  insert into app.inbox_wait as x (key, lead, in_at, out_at) select n.key, n.lead, n.in_at, n.out_at from n
    on conflict (key, lead) do update set in_at = excluded.in_at, out_at = excluded.out_at where (x.in_at, x.out_at) is distinct from (excluded.in_at, excluded.out_at);
end $$;
create function app.inbox_wait_fill() returns void language sql security definer set search_path = app, pg_temp as $$ select app._inbox_wait_fill((select array_agg(a) from app._inbox_all() a)) $$;
-- after something was done: the threads these conversations are in now
create function app._inbox_wait_of(p_convs text[]) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_rows app.inbox_at[];
begin
  if app._inbox_ready() then
    perform app._inbox_refresh(p_convs);
    if app._inbox_ready() then return; end if;
  end if;
  select array_agg(distinct a) into v_rows from unnest(p_convs) c cross join lateral app._inbox_thread(c) a where c is not null;
  perform app._inbox_wait_fill(v_rows, (select array_agg(x) from (select unnest(p_convs) union select a.key from unnest(v_rows) a) k(x)));
end $$;
create function app.inbox_waiting(p_staff uuid) returns integer language sql stable security definer set search_path = app, pg_temp as $$
  select count(*)::int from (select w.key from app.inbox_wait w where app._inbox_sees(p_staff, case when app._inbox_is_person(w.key) then w.key end, nullif(w.lead, ''))
    group by w.key having max(w.in_at) > coalesce(max(w.out_at), '-infinity')) t $$;

-- the first day: what waits for more than a week (old leads still new, old texts, old chats) is done. A newer message waits as always. Call
-- this once, after the hooks are written
create function app.inbox_start() returns integer language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.inbox_state as s (conv, done_at) select a.conv, max(a.in_at) from app._inbox_all() a where a.in_at < now() - interval '7 days' group by a.conv
    on conflict (conv) do update set done_at = greatest(s.done_at, excluded.done_at);
  get diagnostics n = row_count;
  perform app.inbox_wait_fill();
  update app.inbox_sync set full_at = null where one;
  return n;
end $$;

-- somebody answered: the watch stops, leads in the thread were reached, and it is theirs when nobody had it
create function app._inbox_after(p_staff uuid, p_conv text, p_skip text default null) returns void
language plpgsql set search_path = app, pg_temp as $$
declare v_key text; v_convs text[]; r record;
begin
  select min(a.key), array_agg(distinct a.conv) into v_key, v_convs from app._inbox_thread(p_conv) a;
  if v_key is null then return; end if;
  delete from app.inbox_wait where key = v_key;
  -- an agent answered one message, not all of them
  if app._inbox_agent(p_staff) then return; end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  if not exists (select 1 from app.inbox_state s where s.conv = any (v_convs) and s.assigned_to is not null) then update app.inbox_state set assigned_to = p_staff where conv = any (v_convs); end if;
  -- sees, not the lead itself: a lead an email became has the seller of the lead it answers, and nobody else would answer it
  for r in select distinct a.conv as c, a.sees from app._inbox_thread(p_conv) a loop
    perform app._inbox_settle(p_staff, r.c, now());
    if r.c like 'lead:%' and r.c is distinct from p_skip and app._inbox_sees(p_staff, case when app._inbox_is_person(v_key) then v_key end, r.sees) then perform app._inbox_lead_answered(p_staff, substr(r.c, 6)); end if;
  end loop;
  if app._inbox_ready() then perform app._inbox_refresh(v_convs); end if;
  perform app.live_bump(array['chats', 'leads', 'todos']);
end $$;

-- what the reply watch counts for a conversation: an email under its key, all else under its id
create function app._inbox_event_of(p_channel text, p_ref text, p_conv text) returns boolean language sql immutable set search_path = pg_catalog as $$ select p_ref = case when p_channel = 'email' then p_conv else split_part(p_conv, ':', 2) end $$;

-- p.do: link (c, to), unlink (conv), take, release, done (no answer needed; at: the newest message the person saw), undone, reply (channel chat or text, id, body)
-- An email goes through app.lead_email_send with the id of app._inbox_ways.
create function app.inbox_do(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_do text := p ->> 'do'; v_key text; v_person text; v_lead text; v_convs text[]; v_to text := p ->> 'to'; v_was text; v_chat text; v_conv text; v_seen timestamptz; v_rows app.inbox_at[];
begin
  if p_staff is null or app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  select array_agg(a), min(a.key) into v_rows, v_key from app._inbox_thread(coalesce(p ->> 'conv', p ->> 'c')) a;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  select array_agg(distinct a.conv), max(a.lead) into v_convs, v_lead from unnest(v_rows) a where (p ->> 'conv' is null or a.conv = p ->> 'conv') and app._inbox_sees(p_staff, v_person, a.sees)
    and (not a.aside or a.sees is not null or v_person is not null or app._inbox_sees_aside(p_staff));
  if v_convs is null then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;
  if v_do in ('link', 'unlink') then
    if not app._inbox_can(p_staff, 'link', v_person, v_lead) then raise exception 'You can read this conversation, not change it.' using errcode = '42501'; end if;
  elsif not app._inbox_may(p_staff, v_do, v_key, v_rows) then raise exception 'You can read this conversation, not answer it.' using errcode = '42501';
  end if;
  insert into app.inbox_state (conv) select unnest(v_convs) on conflict do nothing;
  case v_do
    when 'link' then
      if v_person is not null then raise exception 'This conversation already belongs to somebody. Take it off them first.' using errcode = 'P0001'; end if;
      if v_to like 'lead:%' then
        if v_lead is not null or not exists (select 1 from app._inbox_thread(v_to) a where a.conv = v_to and app._inbox_sees(p_staff, null, substr(v_to, 6))) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001'; end if;
      elsif v_to is null or not app._inbox_is_person(v_to) or app._inbox_card(v_to) is null or not app._inbox_sees(p_staff, v_to, null) then raise exception 'Choose a customer or a lead from the list.' using errcode = 'P0001';
      end if;
      -- the others of the thread follow the one they belong to
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      update app.inbox_state set link_to = v_to, linked_by = p_staff, linked_at = now(), apart = false where conv = any (v_convs);
    when 'unlink' then
      -- without conv: "Not them" on a suggestion
      if p ->> 'conv' is null and v_person is not null or p ->> 'conv' = v_person then raise exception 'Choose the conversation that is not theirs.' using errcode = 'P0001'; end if;
      v_convs := array[coalesce(p ->> 'conv', v_key)];
      select coalesce(s.link_to, nullif(v_key, s.conv)) into v_was from app.inbox_state s where s.conv = v_convs[1];
      -- what a person linked can be suggested again. What was joined by itself stays apart
      update app.inbox_state set apart = link_to is null, link_to = null, linked_by = null, linked_at = null where conv = v_convs[1];
    when 'take' then
      update app.inbox_state set assigned_to = p_staff where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'take', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'release' then
      update app.inbox_state set assigned_to = null where conv = any (v_convs);
      for v_chat in select substr(c, 6) from unnest(v_convs) c where c like 'chat:%' loop perform app._inbox_chat_do(p_staff, v_chat, 'release', null); end loop;
      for v_conv in select c from unnest(v_convs) c where c like 'lead:%' loop perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end loop;
    when 'done' then
      -- a message that came in while they read still waits
      v_seen := least(coalesce((p ->> 'at')::timestamptz, now()), now());
      update app.inbox_state set done_at = v_seen where conv = any (v_convs);
      update app.inbox_state set done_by = p_staff where conv = any (v_convs);
      for v_conv in select a.conv from unnest(v_rows) a where a.conv = any (v_convs) group by a.conv having coalesce(max(a.in_at), '-infinity') <= v_seen loop
        -- the reminder of the email, and that of a chat or a text, which is under the id alone
        perform app.reply_out(jsonb_build_object('channel', e.channel, 'ref', e.ref, 'by', 'person', 'at', v_seen)) from app.reply_event e where e.replied_at is null and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, v_seen::text); else perform app._inbox_settle(p_staff, v_conv, v_seen); end if;
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); end if;
      end loop;
    when 'undone' then
      for v_conv, v_seen in select s.conv, s.done_at from app.inbox_state s where s.conv = any (v_convs) and s.done_at is not null loop
        update app.reply_event e set replied_at = null, replied_by = null, alerted = false where e.replied_at = v_seen and e.replied_by = 'person' and app._inbox_event_of(e.channel, e.ref, v_conv);
        if v_conv like 'lead:%' then perform app._inbox_lead_do(p_staff, substr(v_conv, 6), v_do); elsif v_conv like 'chat:%' then perform app._inbox_chat_do(p_staff, substr(v_conv, 6), v_do, null); end if;
        -- the To dos that were ticked off in that step: the audit log has its moment
        update app.todo t set done_at = null from (select max(g.at) as at from app.audit_log g where g.action = 'inbox.done' and g.detail -> 'convs' ? v_conv) g
         where t.done_at = g.at and split_part(t.source, ':', 1) in ('sale_chat', 'reply_unanswered', 'sale_message', 'lead_mail', 'lead_unanswered') and t.source like '%:' || split_part(v_conv, ':', 2);
      end loop;
      update app.inbox_state set done_at = null, done_by = null where conv = any (v_convs);
    when 'reply' then
      if not exists (select 1 from jsonb_array_elements(app._inbox_ways(p_staff, v_key, v_rows)) w where w ->> 'channel' = p ->> 'channel' and w ->> 'id' = p ->> 'id') or p ->> 'channel' = 'email' then raise exception 'This conversation cannot be answered that way.' using errcode = 'P0001'; end if;
      if length(btrim(coalesce(p ->> 'body', ''))) not between 1 and 2000 then raise exception 'Write a message of up to 2,000 characters.' using errcode = 'P0001'; end if;
      if p ->> 'channel' = 'chat' then perform app._inbox_chat_do(p_staff, p ->> 'id', 'reply', btrim(p ->> 'body')); else perform app._inbox_text(p_staff, p ->> 'id', btrim(p ->> 'body')); end if;
      perform app._inbox_after(p_staff, v_convs[1]);
    else raise exception 'Choose what to do.' using errcode = '22023';
  end case;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'inbox.' || v_do, coalesce(p ->> 'conv', v_key), jsonb_strip_nulls(jsonb_build_object('to', v_to, 'was', v_was, 'convs', to_jsonb(v_convs), 'channel', p ->> 'channel')));
  perform app.live_bump(array['chats', 'leads', 'todos']);
  perform app._inbox_wait_of(array[v_key, v_convs[1], v_to]);
  return jsonb_build_object('ok', true, 'c', (select max(a.key) from app._inbox_thread(v_convs[1]) a where a.conv = v_convs[1]));
end $$;

-- ---- an email from the inbox goes by the door staff already use (app.lead_email_send): checks, once only, the hourly limit, the outbox
alter function app.lead_email_to(uuid, text) rename to _lead_email_to;
alter function app.lead_email_done(uuid, text, text, text) rename to _lead_email_done;
create function app.lead_email_to(p_staff uuid, p_id text) returns text
language plpgsql stable security definer set search_path = app, pg_temp as $$
declare v_conv text := substr(p_id, 7); v_key text; v_person text; v_lead text; v_sees text; v_to text;
begin
  if p_id not like 'inbox:%' then return app._lead_email_to(p_staff, p_id); end if;
  if app._inbox_agent(p_staff) then raise exception 'The inbox is for people.' using errcode = '42501'; end if;
  select max(a.key), max(a.lead), max(a.sees), app._inbox_to(v_conv, array_agg(a)) into v_key, v_lead, v_sees, v_to from app._inbox_thread(v_conv) a where a.conv = v_conv;
  if v_key is null and app._inbox_is_person(v_conv) then v_key := v_conv; end if;
  v_person := case when app._inbox_is_person(v_key) then v_key end;
  if v_key is null or not app._inbox_sees(p_staff, v_person, v_sees) or v_person = v_conv and app._inbox_card(v_person) is null then raise exception 'That conversation was not found.' using errcode = 'P0001'; end if;
  if not app._inbox_can(p_staff, 'email', v_person, v_lead) then raise exception 'You can read this conversation, not answer it.' using errcode = '42501'; end if;
  return case when v_person = v_conv then app._inbox_card(v_person) ->> 'email' else v_to end;
end $$;
create function app.lead_email_done(p_staff uuid, p_id text, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_conv text := app._inbox_sent_conv(p_id); v_sent bigint;
begin
  select max(id) into v_sent from app.lead_email_sent where lead_id = p_id;
  if p_id not like 'inbox:%' then perform app._lead_email_done(p_staff, p_id, p_subject, p_body);
  else
    insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'inbox.email', v_conv, jsonb_build_object('sent', v_sent));
    -- an email to the seller of a sale is a message of the sale: it stands on the sale and in the account of the seller
    if v_conv like 'sale:%' then insert into app.sale_message (sale_id, sender, staff_id, body) values (substr(v_conv, 6)::uuid, 'staff', p_staff, left(p_body, 4000)); end if;
  end if;
  perform app._inbox_after(p_staff, v_conv, 'lead:' || p_id);
end $$;
-- what we wrote and the row it left in, so that the answer finds it
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $old$  perform app.lead_email_done($old$, $new$  update app.lead_email_sent set body = v_body, outbox_id = (select o.id from app.notification_outbox o where o.status = 'queued' and o.created_at = now() and o.to_address = v_to order by o.subject = v_subject desc limit 1)
   where id = (select max(x.id) from app.lead_email_sent x where x.lead_id = v_id);
  perform app.lead_email_done($new$);
-- the address the person saw when they started to write (p.to): another one is not written to
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $old$  if not app.email_may_send(v_to, 'transactional')$old$, $new$  if p ->> 'to' is not null and lower(btrim(p ->> 'to')) <> v_to then raise exception 'The address of this conversation changed. Look at it, then send again.' using errcode = 'P0001'; end if;
  if not app.email_may_send(v_to, 'transactional')$new$);

-- ---- an email arrives: the mail route calls this one. p: as app.inbound_email_take, with words (what they wrote now) and in_reply_to (the ids it answers)
create function app.inbox_mail_in(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_from text := lower(btrim(p ->> 'from')); v_answers uuid; v_ours boolean; v_lead uuid; v_out jsonb;
begin
  select o.id, lower(btrim(o.to_address)) = v_from into v_answers, v_ours
    from (select distinct k.id from regexp_matches(left(p ->> 'in_reply_to', 8000), '<?([^<>@\s]+)(@[^<>\s]+)?>?', 'g') x, unnest(array[x[1], x[1] || x[2], '<' || x[1] || x[2] || '>']) k(id) where length(k.id) >= 16) t
    join app.notification_outbox o on o.message_id = t.id order by lower(btrim(o.to_address)) = v_from desc, o.created_at desc limit 1;
  -- it answers, from the address we wrote to, an email about one lead: that lead gets it when it is still open, not the newest one of theirs
  if v_ours then select l.id into v_lead from app.lead_email_sent s join app.lead l on l.id::text = s.lead_id where s.outbox_id = v_answers limit 1; end if;
  v_out := app.inbound_email_take(p || jsonb_build_object('answers_lead', v_lead));
  if v_out ->> 'matched' = 'ignored' then return v_out; end if;
  -- an email on a lead that was there already is read with that lead. One that made a lead belongs where our email was
  update app.inbound_email x set words = left(nullif(btrim(p ->> 'words'), ''), 20000), automated = coalesce((p ->> 'auto')::boolean, false), proven = coalesce(v_ours, false),
      answers = case when x.matched <> 'lead' or x.lead_id = v_lead then v_answers end
    where x.id = (select y.id from app.inbound_email y where y.created_at = now() and y.from_address = v_from and y.message_id is not distinct from nullif(p ->> 'message_id', '') limit 1);
  perform app.live_bump(array['chats']);
  return v_out;
end $$;


-- every minute: who waits, for the number in the menu. A large one is read whole once an hour; in between only what each conversation is made of is
-- compared with the last time, and what changed is read again
create function app.inbox_minute() returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_all app.inbox_at[]; v_changed text[]; v_large boolean := (select full_at > now() - interval '1 hour' from app.inbox_sync);
begin
  if v_large then
    select array_agg(coalesce(n.conv, g.conv)) into v_changed from app._inbox_sigs() n full join app.inbox_sig g on g.conv = n.conv where n.sig is distinct from g.sig;
    if v_changed is not null and cardinality(v_changed) <= 1000 then perform app._inbox_refresh(v_changed); end if;
    v_large := coalesce(cardinality(v_changed), 0) <= 1000 and (select full_at is not null from app.inbox_sync);
  end if;
  if v_large then
    update app.inbox_sync set ticked_at = now() where one;
    return;
  end if;
  select array_agg(a) into v_all from app._inbox_all() a;
  begin perform app._inbox_wait_fill(v_all); exception when others then raise warning 'who waits in the inbox: %', sqlerrm; end;
  begin
    if cardinality(v_all) > app._inbox_big() then perform app._inbox_fill(v_all); elsif (select full_at is not null or ticked_at is not null from app.inbox_sync) then perform app._inbox_fill(null); update app.inbox_sync set ticked_at = null where one; end if;
  exception when others then raise warning 'the large inbox: %', sqlerrm; end;
end $$;
select pg_temp.patch_fn('app.reply_watch(timestamptz)'::regprocedure, $old$  return n;$old$, $new$  begin perform app.inbox_minute(); exception when others then raise warning 'the inbox: %', sqlerrm; end;
  return n;$new$);

-- ---- two customers became one; a customer asked to be forgotten. Call these where the business does that
create function app.inbox_moved(p_from text, p_into text) returns void language sql security definer set search_path = app, pg_temp as $$
  -- what was theirs stays theirs, also what was joined by itself. Call this before the records move
  insert into app.inbox_state (conv, link_to, linked_at) select distinct a.conv, p_into, now() from app._inbox_all() a where a.key in (p_from, p_into) and not app._inbox_is_person(a.conv)
    on conflict (conv) do update set link_to = excluded.link_to, linked_at = now(), apart = false where app.inbox_state.link_to is distinct from excluded.link_to
      -- linked to a lead: it stays with that lead, and who may see the lead sees it
      and coalesce(app.inbox_state.link_to, '') not like 'lead:%';
  update app.inbox_state set link_to = p_into where link_to = p_from;
  update app.inbound_mail set person = p_into where person = p_from;
  update app.lead_email_sent set lead_id = 'inbox:' || p_into where lead_id = 'inbox:' || p_from;
  update app.inbox_sync set full_at = null where one $$;
-- p_leads: the ids of their leads. Everything in their conversations goes, also what staff linked to them from another address. A lead an
-- email of theirs became loses who and what, its row stays for the numbers
create function app.inbox_forget(p_address text, p_person text, p_leads text[] default '{}') returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v_mail text := lower(btrim(p_address)); v_convs text[]; v_mails uuid[]; v_made uuid[];
begin
  select array_agg(distinct c) into v_convs from (select a.conv from app._inbox_all() a where a.key = p_person union select p_person union select 'lead:' || x from unnest(p_leads) x
    union select 'lead:' || l.id from app.lead l where lower(btrim(to_jsonb(l) ->> 'email')) = v_mail union select 'mail:' || md5(v_mail) union select 'mailx:' || md5(v_mail)) q(c) where c is not null;
  select array_agg(m.id), array_remove(v_convs || array_agg(distinct x.home) || array_agg('lead:' || m.lead_id), null), array_agg(m.lead_id) filter (where m.matched = 'new_lead') into v_mails, v_convs, v_made from app.inbound_mail m join app._inbox_mails() x on x.id = m.id
    where m.from_address = v_mail or m.person = p_person or x.home = any (v_convs) or 'lead:' || m.lead_id = any (v_convs);
  update app.lead set name = null, email = null, phone = null, message = null where id = any (v_made);
  delete from app.lead_email_sent s where app._inbox_sent_conv(s.lead_id) = any (v_convs) or s.outbox_id in (select o.id from app.notification_outbox o where lower(btrim(o.to_address)) = v_mail);
  delete from app.inbound_mail where id = any (v_mails);
  delete from app.inbox_state where link_to = p_person or conv = any (v_convs);
  delete from app.inbox_wait where key = p_person or key = any (v_convs);
  -- nothing of theirs is kept, and a large inbox is read whole again
  delete from app.inbox_row where key = p_person or key = any (v_convs) or conv = any (v_convs);
  update app.inbox_sync set full_at = null where one;
end $$;


-- ---- BuyBack: what the inbox shows, who may see it and who answers
-- what a form asked, in one or two lines
create function app._inbox_form_words(l app.lead) returns text language sql immutable set search_path = app, pg_temp as $$
  select concat_ws(E'\n\n', case l.kind when 'sell' then 'Sell request' when 'bulk' then 'Business enquiry' when 'ask_us' then 'Asked for a price' when 'buy' then 'Wants to buy from the shop' when 'partner' then 'Partner enquiry'
      when 'callback' then 'Asked for a call' when 'call' then 'Called us' when 'unfinished' then 'Started a form and did not send it' when 'game' then 'Played a game' else 'Contact form' end
      || coalesce(': ' || nullif(concat_ws(', ', l.device ->> 'model_name', l.device ->> 'storage', l.device ->> 'condition_label'), ''), ''), nullif(btrim(l.message), '')) $$;

-- forms (lead:<id>) and the messages on a sale (sale:<id>). A form is a seller's own only when their account or their signed-in chat says so.
-- A form waits until somebody called, wrote or texted; an email on it waits like any other message. A half-filled form waits for nobody
-- Only a lead a person merged belongs to another lead. "Same person" (duplicate_of) comes from a typed address or number: somebody can type the number
-- of another person, so it stays a question on the page of the lead. An unsent form that was merged by itself on the number alone is no more than that
-- An email or a chat that became a lead has no line of its own here. A lead can be held by a colleague: then nobody else of Sales sees it
create or replace function app._inbox_own(p_convs text[] default null) returns setof app.inbox_conv language sql stable set search_path = app, pg_temp as $$
  select 'lead:' || l.id, 'form', coalesce(nullif(btrim(l.name), ''), nullif(btrim(l.company), '')), nullif(lower(btrim(l.email)), ''), nullif(btrim(l.phone), ''), 'seller:' || w.seller_id,
      case when l.outcome_reason is distinct from 'They sent the form after all' or exists (select 1 from app.lead k where k.id = l.merged_into and lower(btrim(k.email)) = lower(btrim(l.email))) then 'lead:' || l.merged_into end,
      case when l.status not in ('won', 'lost', 'spam') and l.merged_into is null then greatest(case when l.status = 'new' and l.first_reply_at is null and l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game') then l.created_at end, m.asked) end,
      greatest(l.first_reply_at, n.answered), greatest(l.created_at, m.newest, n.newest), coalesce(case when m.newest > coalesce(n.newest, '-infinity') then m.words end, n.words, app._inbox_form_words(l)), n.words is not null and not coalesce(m.newest > n.newest, false), null::timestamptz, l.status = 'spam'
    from app.lead l
    left join lateral (select x.seller_id from (select s.seller_id, 1 as o from app.sale s where s.lead_id = l.id union all select c.seller_id, 2 from app.chat c where c.lead_id = l.id) x join app.seller y on y.id = x.seller_id and y.deleted_at is null order by x.o limit 1) w on true
    left join lateral (select max(e.created_at) as newest, max(case when not e.automated then case when not app.message_is_closing(coalesce(e.words, e.body)) then e.created_at end end) filter (where e.matched = 'lead') as asked,
        (array_agg(coalesce(e.words, e.body) order by e.created_at desc))[1] as words from app.inbound_email e where e.lead_id = l.id and e.matched in ('lead', 'new_lead')) m on true
    left join lateral (select max(x.at) as answered, max(x.at) as newest, (array_agg(regexp_replace(x.body, '^Emailed: ', '') order by x.at desc))[1] as words from app.lead_note x where x.lead_id = l.id and x.kind in ('call', 'email', 'text') and x.author is not null) n on true
   where (p_convs is null or l.id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[])) and (l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game') or n.newest is not null or m.newest is not null)
  union all
  select 'sale:' || s.id, 'email', coalesce(nullif(btrim(y.name), ''), nullif(btrim(s.contact ->> 'name'), ''), s.code), nullif(lower(btrim(app.sale_email(s))), ''), nullif(btrim(coalesce(y.phone, s.contact ->> 'phone')), ''), 'seller:' || y.id, 'lead:' || s.lead_id,
      m.asked, m.answered, m.newest, m.words, m.ours, m.seen, false
    from app.sale s left join app.seller y on y.id = s.seller_id and y.deleted_at is null
    cross join lateral (select max(case when x.sender = 'seller' then case when not app.message_is_closing(x.body) then x.at end end) as asked, max(x.at) filter (where x.sender = 'staff') as answered, max(x.at) as newest, max(x.at) filter (where x.sender = 'seller' and x.read_at is not null) as seen,
        (array_agg(x.body order by x.at desc))[1] as words, (array_agg(x.sender = 'staff' order by x.at desc))[1] as ours from app.sale_message x where x.sale_id = s.id) m
   where m.newest is not null and (p_convs is null or s.id = any ((select app._inbox_ids(p_convs, 'sale'))::uuid[])) $$;
create or replace function app._inbox_own_near(p_convs text[]) returns setof text language sql stable set search_path = app, pg_temp as $$
  with i as materialized (select app._inbox_ids(p_convs, 'seller') as seller, app._inbox_ids(p_convs, 'lead') as lead)
  select unnest(array['sale:' || s.id, 'lead:' || s.lead_id]) from i join app.sale s on s.seller_id = any (i.seller) or s.lead_id = any (i.lead)
  union all select 'lead:' || c.lead_id from i join app.chat c on c.seller_id = any (i.seller) where c.lead_id is not null
  union all select 'lead:' || l.id from i join app.lead l on l.merged_into = any (i.lead) $$;
-- a note is for the colleagues who may open the lead
create or replace function app._inbox_own_lines(p_convs text[]) returns setof app.inbox_line language sql stable set search_path = app, pg_temp as $$
  with l as materialized (select * from app.lead where id = any ((select app._inbox_ids(p_convs, 'lead'))::uuid[])), s as materialized (select id, code from app.sale where id = any ((select app._inbox_ids(p_convs, 'sale'))::uuid[]))
  select 'lead:' || l.id, l.created_at, 'form', false, l.name, null::text, app._inbox_form_words(l), false, null::text from l
    where not exists (select 1 from app.inbound_email e where e.lead_id = l.id and e.matched = 'new_lead') and l.kind <> 'chat'
  union all select 'lead:' || l.id, n.at, case when n.kind = 'note' then 'form' else n.kind end, true, app.first_name(a.name), null, n.body, true, null from l join app.lead_note n on n.lead_id = l.id join app.staff a on a.id = n.author
    where n.kind in ('note', 'call', 'text', 'email') and not (n.kind = 'email' and exists (select 1 from app.lead_email_sent x where x.lead_id = l.id::text and x.sent_at = n.at)) and app.lead_visible(l.owner_id, l.status)
  union all select 'sale:' || s.id, m.at, 'email', m.sender = 'staff', app.first_name(a.name), s.code, m.body, false, null from s join app.sale_message m on m.sale_id = s.id left join app.staff a on a.id = m.staff_id
    where m.sender = 'seller' or not exists (select 1 from app.lead_email_sent x where x.lead_id = 'inbox:sale:' || s.id and x.sent_at = m.at) $$;
-- a seller. The label carries no address: it stands in a question ("Is this ...?"). Their page is for Admin, each sale for Sales too
create or replace function app._inbox_card(p_person text) returns jsonb language sql stable set search_path = app, pg_temp as $$
  select jsonb_build_object('label', coalesce(nullif(btrim(y.name), ''), 'Seller'), 'email', y.email, 'phone', y.phone, 'url', '/admin/sellers/' || y.id,
      'records', (select coalesce(jsonb_agg(jsonb_build_object('label', s.code, 'status', replace(s.status, '_', ' '), 'url', '/staff/sales/' || s.id) order by s.created_at desc), '[]') from (select * from app.sale x where x.seller_id = y.id order by x.created_at desc limit 5) s))
    from app.seller y where y.id::text = substr(p_person, 8) and p_person like 'seller:%' and y.deleted_at is null $$;
-- Admin and Sales answer customers. Sales: not the lead of a colleague, except one with a chat or a sale, which everybody of Sales opens
create or replace function app._inbox_sees(p_staff uuid, p_person text, p_lead text) returns boolean language plpgsql stable set search_path = app, pg_temp as $$
declare v_role text := coalesce(app.role_now(), (select case when s.owner then 'admin' else s.role end from app.staff s where s.id = p_staff and s.active));
begin
  if v_role = 'admin' then return true; end if;
  return coalesce(v_role, '') = 'sales' and (p_lead is null or exists (select 1 from app.lead l where l.id = p_lead::uuid and (l.owner_id = p_staff or l.owner_id is null and l.status in ('new', 'contacted', 'qualified', 'quoted')))
    or exists (select 1 from app.chat c where c.lead_id = p_lead::uuid) or exists (select 1 from app.sale s where s.lead_id = p_lead::uuid));
end $$;
create or replace function app._inbox_sees_aside(p_staff uuid) returns boolean language sql stable set search_path = app, pg_temp as $$
  select coalesce(app.role_now(), (select case when s.owner then 'admin' else s.role end from app.staff s where s.id = p_staff)) = 'admin' $$;
create or replace function app._inbox_find(p_text text) returns table (key text, label text, detail text) language sql stable set search_path = app, pg_temp as $$
  with q as (select '%' || replace(replace(replace(p_text, '\', '\\'), '%', '\%'), '_', '\_') || '%' as t, case when length(regexp_replace(p_text, '\D', '', 'g')) >= 7 then right(regexp_replace(p_text, '\D', '', 'g'), 10) end as n)
  (select 'seller:' || y.id, coalesce(nullif(btrim(y.name), ''), 'Seller'), 'Seller since ' || to_char(y.created_at at time zone 'America/Toronto', 'Mon FMDD, YYYY') from app.seller y, q
    where y.deleted_at is null and (lower(concat_ws(' ', y.name, y.email)) like q.t or regexp_replace(y.phone, '\D', '', 'g') like '%' || q.n or exists (select 1 from app.seller_alias a where a.seller_id = y.id and a.email like q.t)
      or exists (select 1 from app.sale s where s.seller_id = y.id and lower(s.code) like q.t)) order by y.created_at desc limit 20)
  union all (select 'lead:' || l.id, coalesce(nullif(btrim(l.name), ''), nullif(btrim(l.company), ''), 'Lead'), 'Lead of ' || to_char(l.created_at at time zone 'America/Toronto', 'Mon FMDD, YYYY') || coalesce(', ' || (l.device ->> 'model_name'), '') from app.lead l, q
    where l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game') and l.status <> 'spam' and l.merged_into is null and (lower(concat_ws(' ', l.name, l.company, l.email)) like q.t or regexp_replace(l.phone, '\D', '', 'g') like '%' || q.n) order by l.created_at desc limit 20) $$;
create or replace function app._inbox_people() returns table (person text, email text, phone text) language sql stable set search_path = app, pg_temp as $$
  select 'seller:' || y.id, y.email, y.phone from app.seller y where y.deleted_at is null
  union all select 'seller:' || y.id, a.email, null from app.seller_alias a join app.seller y on y.id = a.seller_id where y.deleted_at is null $$;
-- their sales, the emails and notices we sent, and the visits of the browsers their forms came from
create or replace function app._inbox_events(p_person text, p_before timestamptz) returns table (at timestamptz, kind text, title text, detail text, url text) language sql stable set search_path = app, pg_temp as $$
  with y as (select id from app.seller where id::text = substr(p_person, 8) and p_person like 'seller:%')
  (select h.at, 'work', s.code || ': ' || replace(h.to_status, '_', ' '), null::text, '/staff/sales/' || s.id from y join app.sale s on s.seller_id = y.id join app.sale_history h on h.sale_id = s.id where h.at < p_before order by h.at desc limit 60)
  union all (select o.created_at, 'update', t.label, null, null from y cross join lateral unnest(app.seller_emails(y.id)) e(mail) join app.notification_outbox o on lower(btrim(o.to_address)) = lower(btrim(e.mail)) join app.notification_type t on t.code = o.code
    where o.status = 'sent' and t.category <> 'marketing' and o.created_at < p_before order by o.created_at desc limit 60)
  union all (select v.first_at, 'site', v.pages || case when v.pages = 1 then ' page' else ' pages' end || coalesce(', last ' || split_part(v.path, '?', 1), ''), v.device, null from app.visitor_session v where v.first_at < p_before
    and v.vid in (select l.visitor from y join app.sale s on s.seller_id = y.id join app.lead l on l.id = s.lead_id where l.visitor is not null) order by v.first_at desc limit 60) $$;
-- opening a conversation reads its alerts, as opening the lead or the sale does, and the messages of the sale
create or replace function app._inbox_opened(p_staff uuid, p_convs text[]) returns void language sql set search_path = app, pg_temp as $$
  update app.sale_message set read_at = now() where read_at is null and sender = 'seller' and sale_id = any (app._inbox_ids(p_convs, 'sale'));
  select app.alert_seen_all(split_part(c, ':', 2)) from unnest(p_convs) c where c ~ '^(lead|sale):' $$;
-- one answer is an answer to the person: the chat waits no longer and each To do about a message of theirs is done. p_at: up to this moment
create function app._inbox_settle(p_staff uuid, p_conv text, p_at timestamptz) returns void language plpgsql set search_path = app, pg_temp as $$
declare v_id uuid := case when p_conv ~ '^(chat|lead|sale):' then split_part(p_conv, ':', 2)::uuid end;
begin
  if p_conv like 'chat:%' then
    update app.chat c set status = 'open', waiting_since = null, owner_id = coalesce(c.owner_id, p_staff) where c.id = v_id and c.status = 'waiting' and not exists (select 1 from app.chat_message m where m.chat_id = c.id and m.sender = 'visitor' and m.at > p_at);
    if exists (select 1 from app.chat c where c.id = v_id and c.status = 'waiting') then return; end if;
    update app.todo set done_at = now() where source in ('sale_chat:' || v_id, 'reply_unanswered:chat:' || v_id) and done_at is null;
    perform app.reply_out(jsonb_build_object('channel', 'chat', 'ref', v_id, 'by', 'person', 'at', p_at));
  elsif p_conv like 'sale:%' then update app.todo set done_at = now() where source = 'sale_message:' || v_id and done_at is null and not exists (select 1 from app.sale_message m where m.sale_id = v_id and m.sender = 'seller' and m.at > p_at);
  elsif p_conv like 'lead:%' then update app.todo set done_at = now() where source = 'lead_mail:' || v_id and done_at is null and not exists (select 1 from app.inbound_email m where m.lead_id = v_id and m.matched = 'lead' and m.created_at > p_at);
  end if;
end $$;
-- the other leads in the conversation were reached too. Not one with a number nobody called: calls first
create or replace function app._inbox_lead_answered(p_staff uuid, p_lead text) returns void language plpgsql set search_path = app, pg_temp as $$
begin
  update app.lead set first_reply_at = now(), last_contact_at = now(), status = 'contacted', owner_id = coalesce(owner_id, p_staff), claimed_at = coalesce(claimed_at, now()), next_step = 'Send the offer', updated_at = now()
   where id = p_lead::uuid and status = 'new' and first_reply_at is null and merged_into is null and source <> 'unfinished_form' and (phone is null or kind = 'chat' or app.role_now() = 'admin');
  if found then update app.todo set done_at = now() where source = 'lead_unanswered:' || p_lead and done_at is null; end if;
end $$;
-- take, give back and No answer needed do on the lead what Leads does, by its functions and in its words. No answer needed: contacted, with no
-- time of a reply, so it counts as none, and a line in the history of the lead. That line is how undone knows it
create or replace function app._inbox_lead_do(p_staff uuid, p_lead text, p_do text) returns void language plpgsql set search_path = app, pg_temp as $$
declare l app.lead;
begin
  select * into l from app.lead where id = p_lead::uuid and merged_into is null and status not in ('won', 'lost', 'spam');
  if l.id is null then return; end if;
  if p_do = 'take' and l.owner_id is distinct from p_staff then perform app.lead_claim(jsonb_build_object('id', l.id));
  elsif p_do = 'release' and l.owner_id = p_staff then perform app.lead_release(jsonb_build_object('id', l.id));
  elsif p_do = 'done' and l.status = 'new' and l.first_reply_at is null and l.source <> 'unfinished_form' and l.kind not in ('unfinished', 'game') then
    update app.lead set status = 'contacted', updated_at = now() where id = l.id;
    update app.todo set done_at = now() where source = 'lead_unanswered:' || l.id and done_at is null;
    insert into app.lead_note (lead_id, body, kind, author) values (l.id, 'No answer needed', 'status', p_staff);
  elsif p_do = 'undone' and l.status = 'contacted' and l.first_reply_at is null and (select n.body = 'No answer needed' from app.lead_note n where n.lead_id = l.id and n.kind = 'status' order by n.at desc limit 1) then
    update app.lead set status = 'new', updated_at = now() where id = l.id;
    insert into app.lead_note (lead_id, body, kind, author) values (l.id, 'It waits for an answer again', 'status', p_staff);
  end if;
end $$;

-- ---- the doors. Sales see an address or a number only as far as the lead and the sale show it to them
create function app._inbox_mask(p text) returns text language sql immutable set search_path = app, pg_temp as $$
  select case when p like '%@%' then regexp_replace(p, '^(.).*(@.*)$', '\1•••\2') when p ~ '^\+?[0-9() .-]{7,}$' then app.mask_phone(p) else p end $$;
create function app._inbox_holds(p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $$
  select app.role_now() = 'admin' or p_lead is null or exists (select 1 from app.lead l where l.id = p_lead::uuid and l.owner_id = app.staff_now()) or exists (select 1 from app.sale s where s.lead_id = p_lead::uuid) $$;
create function app.inbox_staff_read(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb := app.inbox_read(app.staff_now(), p); v_admin boolean := app.role_now() = 'admin'; v_what text := coalesce(p ->> 'what', 'list'); v_lead text; v_sale text; v_hold boolean; v_chats uuid[]; v_vid text;
begin
  if v_what = 'list' and not v_admin then
    return v || jsonb_build_object('rows', (select coalesce(jsonb_agg(r || jsonb_build_object('name', app._inbox_mask(r ->> 'name')) order by o), '[]') from jsonb_array_elements(v -> 'rows') with ordinality x(r, o)));
  elsif v_what <> 'thread' then return v;
  end if;
  v_lead := v ->> 'lead'; v_hold := app._inbox_holds(v_lead);
  v_sale := (select min(x ->> 'conv') from jsonb_array_elements(v -> 'parts') x where x ->> 'conv' like 'sale:%');
  -- a lead or a sale without an account has a page too: the name leads to it
  if jsonb_typeof(v -> 'card') is distinct from 'object' then
    v := v || jsonb_build_object('card', case when v_sale is not null or v_lead is not null then jsonb_build_object('label', v ->> 'name', 'url', case when v_lead is not null then '/staff/leads/' || v_lead else '/staff/sales/' || substr(v_sale, 6) end,
      'records', (select coalesce(jsonb_agg(jsonb_build_object('label', s.code, 'status', replace(s.status, '_', ' '), 'url', '/staff/sales/' || s.id)), '[]') from app.sale s where s.id::text = substr(v_sale, 6) or s.lead_id::text = v_lead)) end);
  end if;
  -- its chats: an open one can be closed here, and the visits of the browser it was written in are one press away
  v_chats := app._inbox_ids(array(select x ->> 'conv' from jsonb_array_elements(v -> 'parts') x), 'chat');
  v := v || jsonb_build_object('chats', (select coalesce(jsonb_agg(c.id order by c.last_at desc), '[]') from app.chat c where c.status <> 'closed' and c.id = any (v_chats)));
  v_vid := (select c.visitor from app.chat c where c.visitor ~ '^[A-Za-z0-9_-]{1,80}$' and c.id = any (v_chats) order by c.last_at desc limit 1);
  if v_vid is not null then
    v := v || jsonb_build_object('card', case when jsonb_typeof(v -> 'card') = 'object' then v -> 'card' else jsonb_build_object('label', v ->> 'name') end
      || jsonb_build_object('records', coalesce(v #> '{card,records}', '[]') || jsonb_build_object('label', 'See what they looked at', 'url', '/staff/visitors?vid=' || v_vid)));
  end if;
  if v_admin then return v; end if;
  if v #>> '{card,url}' like '/admin/%' then v := jsonb_set(v, '{card}', (v -> 'card') - 'url'); end if;
  v := jsonb_set(v, '{name}', coalesce(to_jsonb(app._inbox_mask(v ->> 'name')), 'null'));
  if v -> 'card' <> 'null' then v := jsonb_set(v, '{card}', (v -> 'card') - 'email' - 'phone' || jsonb_build_object('label', app._inbox_mask(v #>> '{card,label}'))); end if;
  if not exists (select 1 from app.lead l where l.id::text = v_lead and (l.owner_id = app.staff_now() or app.phone_unlocked_for(app.staff_now(), l.id))) then v := v || jsonb_build_object('phone', app.mask_phone(v ->> 'phone')); end if;
  if v_hold then return v; end if;
  return v || jsonb_build_object('email', app._inbox_mask(v ->> 'email'), 'ways', (select coalesce(jsonb_agg(w || jsonb_build_object('to', app._inbox_mask(w ->> 'to')) order by o), '[]') from jsonb_array_elements(v -> 'ways') with ordinality x(w, o)));
end $$;
create function app.inbox_staff_do(p jsonb) returns jsonb language sql security definer set search_path = app, pg_temp as $$ select app.inbox_do(app.staff_now(), p) $$;
create function app.inbox_staff_email(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_to text;
begin
  -- the address was hidden from them: it is the same one when it hides to the same
  if p ->> 'to' like '%•%' then
    v_to := app.lead_email_to(app.staff_now(), left(p ->> 'id', 80));
    if app._inbox_mask(v_to) = p ->> 'to' then p := p || jsonb_build_object('to', v_to); end if;
  end if;
  return app.lead_email_send(app.staff_now(), p);
end $$;
insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:inbox', 'app.inbox_staff_read', '{sales}', 'This is for Sales and administrators.'),
  ('staff_do:inbox', 'app.inbox_staff_do', '{sales}', 'This is for Sales and administrators.'),
  ('staff_do:inbox_email', 'app.inbox_staff_email', '{sales}', 'This is for Sales and administrators.');
-- what the seller wrote may stand in an email about the sale
select pg_temp.patch_fn('app.lead_email_send(uuid, jsonb)'::regprocedure, $o$app.contact_given(v_to, null, v_id)$o$, $n$app.contact_given(v_to, case when v_id like 'inbox:sale:%' then substr(v_id, 12)::uuid end, v_id)$n$);
-- the number in the menu
select pg_temp.patch_fn('app.today(jsonb)'::regprocedure, $o$    'ids_pending', $o$, $n$    'inbox', case when app.role_now() in ('admin', 'sales') then app.inbox_waiting(app.staff_now()) else 0 end,
    'ids_pending', $n$);

-- mail set aside: a notice of a bank is for an Admin
select pg_temp.patch_fn('app.emails_set_aside(jsonb)'::regprocedure, $o$where matched = 'set_aside' order$o$, $n$where matched = 'set_aside' and (why is distinct from 'bank' or app.role_now() = 'admin') order$n$);
select pg_temp.patch_fn('app.email_to_lead(jsonb)'::regprocedure, $o$if e.id is null then$o$, $n$if e.id is null or e.why = 'bank' and app.role_now() <> 'admin' then$n$);
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$status not in ('won', 'lost', 'spam') order by created_at desc limit 1$o$, $n$status not in ('won', 'lost', 'spam') order by (id::text = p ->> 'answers_lead') desc nulls last, created_at desc limit 1$n$);

-- an alert or a To do about a message opens the conversation
select pg_temp.patch_fn('app.inbound_email_take(jsonb)'::regprocedure, $o$' replied by email', '/staff/leads/' || l.id$o$, $n$' replied by email', '/staff/inbox?c=lead:' || l.id$n$);
select pg_temp.patch_fn('app.sale_message_from_seller(uuid, text)'::regprocedure, $o$'A seller wrote about ' || s.code, '/staff/sales/' || s.id$o$, $n$'A seller wrote about ' || s.code, '/staff/inbox?c=sale:' || s.id$n$);
select pg_temp.patch_fn('app.sale_message_from_seller(uuid, text)'::regprocedure, $o$'sales', '/staff/sales/' || s.id, s.owner_id$o$, $n$'sales', '/staff/inbox?c=sale:' || s.id, s.owner_id$n$);
select pg_temp.patch_fn('app._lead_mail_turn(timestamptz)'::regprocedure, $o$an agent answers it. Open the lead and write back.', 1, 'lead_mail:' || l.id, '/staff/leads/' || l.id$o$, $n$an agent answers it. Open it and write back.', 1, 'lead_mail:' || l.id, '/staff/inbox?c=lead:' || l.id$n$);
select pg_temp.patch_fn('app._lead_mail_turn(timestamptz)'::regprocedure, $o$Nobody answered yet. Open the lead and write back.$o$, $n$Nobody answered yet. Open it and write back.$n$);
select pg_temp.patch_fn('app._lead_mail_turn(timestamptz)'::regprocedure, $o$'lead_mail:' || r.lead_id, '/staff/leads/' || r.lead_id$o$, $n$'lead_mail:' || r.lead_id, '/staff/inbox?c=lead:' || r.lead_id$n$);
select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$then '/staff/unanswered' when$o$, $n$then '/staff/inbox' when$n$);
select pg_temp.patch_fn('app.link_opens(text)'::regprocedure, $o$'^/staff/leads/([0-9a-f]$o$, $n$'^/staff/(?:leads/|inbox[?]c=lead:)([0-9a-f]$n$);
select pg_temp.patch_fn('app.chat_handoff(text, text)'::regprocedure, $o$'A chat is waiting for a person', '/staff/chats/' ||$o$, $n$'A chat is waiting for a person', '/staff/inbox?c=chat:' ||$n$);
select pg_temp.patch_fn('app.chat_handoff(text, text)'::regprocedure, $o$'sales', '/staff/chats/' || c.id$o$, $n$'sales', '/staff/inbox?c=chat:' || c.id$n$);
select pg_temp.patch_fn('app.chats_waiting_tick(timestamptz)'::regprocedure, $o$'/staff/chats/' ||$o$, $n$'/staff/inbox?c=chat:' ||$n$);
select pg_temp.patch_fn('app.reply_todo_words()'::regprocedure, $o$'/staff/chats/' ||$o$, $n$'/staff/inbox?c=chat:' ||$n$);
select pg_temp.patch_fn('app.chat_send(jsonb)'::regprocedure, $o$url = '/staff/chats/' || c.id$o$, $n$url in ('/staff/chats/' || c.id, '/staff/inbox?c=chat:' || c.id)$n$);
select pg_temp.patch_fn('app.lead_gone()'::regprocedure, $o$url = '/staff/leads/' || old.id$o$, $n$url in ('/staff/leads/' || old.id, '/staff/inbox?c=lead:' || old.id)$n$);
select pg_temp.patch_fn('app.alert_about(text)'::regprocedure, $o$'^/staff/leads/($o$, $n$'^/staff/(?:leads/|inbox[?]c=lead:)($n$);
select pg_temp.patch_fn('app.alert_about(text)'::regprocedure, $o$'^/staff/chats/($o$, $n$'^/staff/(?:chats/|inbox[?]c=chat:)($n$);
select pg_temp.patch_fn('app.alert_about(text)'::regprocedure, $o$'^/staff/sales/($o$, $n$'^/staff/(?:sales/|inbox[?]c=sale:)($n$);
-- locks-ok: new columns without a rewrite and two indexes on the small table of emails, then a handful of rows: milliseconds
update app.todo_rule set url = '/staff/inbox' where url = '/staff/unanswered';
update app.todo set url = '/staff/inbox?c=chat:' || substr(url, 14) where url like '/staff/chats/%' and done_at is null;
update app.todo set url = '/staff/inbox' where url = '/staff/unanswered' and done_at is null;
update app.todo set url = '/staff/inbox?c=sale:' || split_part(source, ':', 2) where source like 'sale_message:%' and done_at is null;
update app.todo set url = '/staff/inbox?c=lead:' || split_part(source, ':', 2) where source like 'lead_mail:%' and done_at is null;
-- "No answer needed" counts for the agents and for the To do of an email too
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$         order by v.id limit 1) m on true
     where (c.status$o$, $n$           and not exists (select 1 from app.inbox_state d where d.conv = 'chat:' || c.id and d.done_by is not null and d.done_at >= v.at)
         order by v.id limit 1) m on true
     where (c.status$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$a.sender = 'staff'), '-infinity') order by v.at limit 1) m on true),$o$, $n$a.sender = 'staff'), '-infinity')
           and not exists (select 1 from app.inbox_state d where d.conv = 'sale:' || s.id and d.done_by is not null and d.done_at >= v.at) order by v.at limit 1) m on true),$n$);
select pg_temp.patch_fn('app._lead_mail_waits()'::regprocedure, $o$   order by m.lead_id, m.created_at$o$, $n$     and not exists (select 1 from app.inbox_state d where d.conv = 'lead:' || m.lead_id and d.done_by is not null and d.done_at >= m.created_at)
   order by m.lead_id, m.created_at$n$);

-- two accounts of one seller: their conversations go along. An account that is deleted takes its emails away
select pg_temp.patch_fn('app.seller_merge(jsonb)'::regprocedure, $o$  update app.sale set seller_id = k.id where seller_id = m.id;$o$, $n$  perform app.inbox_moved('seller:' || m.id, 'seller:' || k.id);
  update app.sale set seller_id = k.id where seller_id = m.id;$n$);
select pg_temp.patch_fn('app.seller_delete(uuid)'::regprocedure, $o$  perform app.lead_erase(x, s.phone) from$o$, $n$  perform app.inbox_forget(x, 'seller:' || p_seller, (select array_agg(z.lead_id::text) from app.sale z where z.seller_id = p_seller and z.lead_id is not null)) from unnest(array_append(app.seller_emails(p_seller), s.email::text)) x;
  perform app.lead_erase(x, s.phone) from$n$);

-- the words of the emails sent before today are in the notes of the lead
update app.lead_email_sent s set body = (select substr(n.body, length('Emailed: ' || s.subject) + 3) from app.lead_note n where n.lead_id::text = s.lead_id and n.author = s.staff_id and n.at = s.sent_at and n.body like 'Emailed: %' limit 1) where s.body is null;

-- ---- slow pages
-- Slow staff pages (REQ-150): how long each page took to open, by its pattern and nothing else: no person, no number of a record, no search.
-- Once a day one To do names the slowest pages of the day before. Apply after alerts.sql.tmpl. America/Toronto: the business's own.
-- The server's side: src/page-time. Kept seven days.
create table app.page_time (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  route text not null check (route ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$'),
  ms    integer not null check (ms between 0 and 600000)
);
create index page_time_at on app.page_time (at);
-- the days that were looked at, with the pages that were slow: a day is never told twice
create table app.page_time_day (
  day   date primary key,
  pages jsonb not null,
  at    timestamptz not null default now()
);
alter table app.page_time enable row level security;
alter table app.page_time_day enable row level security;
revoke all on app.page_time, app.page_time_day from public, anon, authenticated;

-- ---- the business writes these again (same signatures)
-- from how many milliseconds a page is slow, and how many openings it needs. Read them from the settings table, for instance slow_page_seconds (4)
create function app._slow_pages_rule() returns table (limit_ms integer, openings integer)
language sql stable set search_path = app, pg_temp as $$ select 4000, 5 $$;
-- a new To do for an Admin. Its source is slow_pages
create function app._slow_pages_todo(p_title text) returns void
language sql security definer set search_path = app, pg_temp as $$ insert into app.todo (title, priority, source) values (p_title, 2, 'slow_pages') $$;

-- p: [{route, ms}], at most 1000 in one call. What is no route or no time is left out.
create function app.page_time_add(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.page_time (route, ms)
  select x ->> 'route', least((x ->> 'ms')::numeric, 600000)::integer
    from (select x from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x limit 1000) q
   where x ->> 'route' ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$' and case when jsonb_typeof(x -> 'ms') = 'number' then (x ->> 'ms')::numeric >= 0 else false end;
  get diagnostics n = row_count;
  return n;
end $$;

-- The job, every hour: looks once at the day before. A page is slow when a quarter of its openings took longer than the limit, so one cold
-- start does not count. While the last To do is open it gets the new words: there is never a second one. Answers how many pages were slow.
create function app.slow_pages_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (p_now at time zone 'America/Toronto')::date - 1; v_pages jsonb; v_title text; r record;
begin
  select * into r from app._slow_pages_rule();
  select coalesce(jsonb_agg(jsonb_build_object('route', q.route, 'ms', q.ms, 'openings', q.n) order by q.ms desc, q.route), '[]') into v_pages
    from (select t.route, count(*) as n, round(percentile_cont(0.75) within group (order by t.ms))::integer as ms from app.page_time t
           where t.at >= v_day::timestamp at time zone 'America/Toronto' and t.at < (v_day + 1)::timestamp at time zone 'America/Toronto'
           group by t.route having count(*) >= r.openings) q where q.ms > r.limit_ms;
  insert into app.page_time_day (day, pages) values (v_day, v_pages) on conflict (day) do nothing;
  if not found then return 0; end if;
  delete from app.page_time where at < p_now - interval '7 days';
  delete from app.page_time_day where day < v_day - 30;
  if v_pages = '[]' then return 0; end if;
  select left(format('Slow staff pages on %s: %s', to_char(v_day, 'Mon FMDD'), string_agg(format('%s %s s (opened %s times)', x ->> 'route', round((x ->> 'ms')::numeric / 1000, 1), x ->> 'openings'), ', ' order by n)), 200)
    into v_title from jsonb_array_elements(v_pages) with ordinality y(x, n) where n <= 3;
  update app.todo set title = v_title where source = 'slow_pages' and done_at is null;
  if not found then perform app._slow_pages_todo(v_title); end if;
  return jsonb_array_length(v_pages);
end $$;


insert into app.setting (key, value, label, grp, is_public) values
  ('slow_page_seconds', '4', 'Seconds from which a staff page is slow: once a day a To do names the slowest pages', 'site', false),
  ('slow_page_openings', '5', 'How many times a day a staff page must be opened before it counts as slow', 'site', false);
insert into app.todo_rule (src, role, admin_only) values ('slow_pages', 'admin', 'Only an Admin looks at how the site runs.');
create or replace function app._slow_pages_rule() returns table (limit_ms integer, openings integer)
language sql stable set search_path = app, pg_temp as $$ select (greatest(app.setting_num('slow_page_seconds', 4), 1) * 1000)::integer, greatest(app.setting_num('slow_page_openings', 5), 1)::integer $$;
create or replace function app._slow_pages_todo(p_title text) returns void
language sql security definer set search_path = app, pg_temp as $$ insert into app.todo (title, due, priority, source, role, url) values (p_title, app.today_toronto(), 2, 'slow_pages', 'admin', '/admin/self-healing') $$;

-- ---- failed jobs: one stays visible until its next good run, and one that is no longer in the plan is forgotten
select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$where not t.ok and t.at > p_now - interval '2 hours' and t.job <> 'heal'$o$, $n$where not t.ok and t.job <> 'heal'$n$);
select pg_temp.patch_fn('app.heal_tick_report(jsonb,timestamptz)'::regprocedure, $o$    continue when coalesce(r ->> 'name', '')$o$, $n$    if jsonb_typeof(r -> 'plan') = 'array' and r -> 'plan' <> '[]' then delete from app.heal_tick_run t where not t.ok and not (r -> 'plan' ? t.job); end if;
    continue when coalesce(r ->> 'name', '')$n$);
delete from app.heal_tick_run where not ok and at < now() - interval '8 days';

-- the server calls four of these, and the doors above; everything else is for them alone
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_inbox\_%' or p.proname like 'inbox\_%' or p.proname in ('_lead_email_to', '_lead_email_done', 'lead_email_to', 'lead_email_done', 'message_is_closing', '_slow_pages_rule', '_slow_pages_todo', 'page_time_add', 'slow_pages_tick')) loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.inbox_mail_in(jsonb), app.page_time_add(jsonb), app.slow_pages_tick(timestamptz) to service_role;

-- what is older than a week does not wait on the first day
select app.inbox_start();
update app.schema_marker set version = 173, applied_at = now();

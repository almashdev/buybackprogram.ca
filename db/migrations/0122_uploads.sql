-- 0122 (REQ-112): photos go out behind the person, many at once. The kit's upload receipts first (a photo sent again stores
-- nothing twice), then the two functions that record a photo take the same storage key twice for one photo, and a photo of a
-- check of the device test joins that check as it arrives: nobody waits, and an answer given meanwhile is never overwritten.

-- Uploads sent in the background (kit uploads): what was already stored for a key the device made, so a retry stores nothing
-- twice. After platform. One table behind the server role; storeOnce in @almash/kit/uploads/server calls the functions.
--   upload_claim(owner, place, key)          {"state":"new","try":n}, {"state":"busy"} or {"state":"done","answer":{...}}
--   upload_done(owner, place, key, answer)   keeps the answer; the first one kept wins and is given back
--   upload_release(owner, place, key, try)   the try failed: the next one starts clean
-- Owner is the account's id. A device keeps a file for 7 days, so a key is kept for 14. A try with no answer after 5 minutes
-- (the server stopped) may be taken over.
create table app.upload_receipt (
  owner      text not null check (length(owner) between 1 and 160 and owner !~ '[@[:space:]]'),
  place      text not null check (place ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  key        uuid not null,
  tries      int not null default 1,
  claimed_at timestamptz not null default now(),
  answer     jsonb check (pg_column_size(answer) <= 8192),
  created_at timestamptz not null default now(),
  primary key (owner, place, key)
);
create index upload_receipt_created on app.upload_receipt (created_at);
alter table app.upload_receipt enable row level security;
revoke all on app.upload_receipt from public, anon, authenticated, service_role;

create function app.upload_claim(p_owner text, p_place text, p_key uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.upload_receipt;
begin
  delete from app.upload_receipt where created_at < now() - interval '14 days';
  insert into app.upload_receipt as u (owner, place, key) values (p_owner, p_place, p_key)
    on conflict (owner, place, key) do update set tries = u.tries + 1, claimed_at = now()
      where u.answer is null and u.claimed_at < now() - interval '5 minutes'
    returning * into r;
  if found then return jsonb_build_object('state', 'new', 'try', r.tries); end if;
  select * into r from app.upload_receipt where owner = p_owner and place = p_place and key = p_key;
  if r.answer is null then return jsonb_build_object('state', 'busy'); end if;
  return jsonb_build_object('state', 'done', 'answer', r.answer);
end $$;
create function app.upload_done(p_owner text, p_place text, p_key uuid, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  update app.upload_receipt set answer = coalesce(answer, p_answer) where owner = p_owner and place = p_place and key = p_key returning answer into v;
  return coalesce(v, p_answer);
end $$;
create function app.upload_release(p_owner text, p_place text, p_key uuid, p_try int) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt where owner = p_owner and place = p_place and key = p_key and answer is null and tries = p_try
$$;
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from public, anon, authenticated;
grant execute on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) to service_role;


create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- A photo of one check of the open device test joins that check beside the photos it has. A check that is only a photo passes with
-- its first one, as before; any other check has its answer first. Called by document_add in the same transaction, so a photo the
-- check refuses is not filed on the sale either.
create function app.checklist_photo_add(p_device uuid, p_item text, p_doc uuid, p_staff uuid) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare r app.checklist_run; i app.checklist_item; v_has uuid[];
begin
  if not exists (select 1 from app.staff where id = p_staff and active and role in ('admin', 'intake')) then raise exception 'Inspection photos are added by Intake.' using errcode = '42501'; end if;
  r := app.device_test_run(p_device, 'staff', array['open']);
  if r.id is null then raise exception 'This device test is finished. Start it again to add a photo.' using errcode = 'P0001'; end if;
  perform 1 from app.checklist_run where id = r.id and status = 'open' for update;
  if not found then raise exception 'This device test is finished. Start it again to add a photo.' using errcode = 'P0001'; end if;
  select * into i from app.checklist_item where template_id = r.template_id and key = p_item and stage = r.stage;
  if i.key is null or i.photo = 'never' or not app.checklist_applies(i.applies, r.ctx) then raise exception 'That check takes no photo.' using errcode = 'P0001'; end if;
  select doc_ids into v_has from app.checklist_result where run_id = r.id and item_key = i.key;
  if not found then
    if i.widget <> 'photo' then raise exception 'Answer the check first, then add its photo: %.', i.label using errcode = 'P0001'; end if;
    perform app.checklist_result_set(r.id, jsonb_build_object('item', i.key, 'outcome', 'pass', 'doc_ids', jsonb_build_array(p_doc)));
  else
    if cardinality(v_has) >= 12 then raise exception 'A check holds 12 photos at most.' using errcode = 'P0001'; end if;
    update app.checklist_result set doc_ids = doc_ids || p_doc, at = now() where run_id = r.id and item_key = i.key;
  end if;
  update app.checklist_run set by_staff = p_staff where id = r.id and by_staff is distinct from p_staff;
end $$;
revoke all on function app.checklist_photo_add(uuid, text, uuid, uuid) from public, anon, authenticated;

-- the same file recorded again (its first answer was lost) is the photo that is there; one already removed stays removed
select pg_temp.patch_fn('app.document_add(jsonb)'::regprocedure,
  $$  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;$$,
  $$  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  select id into v_id from app.document where storage_key = p ->> 'key' and sale_id = s.id and purged_at is null;
  if found then return jsonb_build_object('ok', true, 'id', v_id); end if;
  if exists (select 1 from app.document where storage_key = p ->> 'key') then raise exception 'That file was already used. Add it again.' using errcode = 'P0001'; end if;$$);
select pg_temp.patch_fn('app.document_add(jsonb)'::regprocedure,
  $$  if v_kind = 'id_front' then perform app.identity_submit(s, v_id); end if;$$,
  $$  if v_kind = 'id_front' then perform app.identity_submit(s, v_id); end if;
  if nullif(p ->> 'item', '') is not null then
    if v_kind <> 'intake_photo' or nullif(p ->> 'device_id', '') is null then raise exception 'That check takes no photo.' using errcode = 'P0001'; end if;
    -- as for every answer of a device test: its photos are photos of this very sale
    if not exists (select 1 from app.sale_device x where x.id = (p ->> 'device_id')::uuid and x.sale_id = s.id) then raise exception 'That device is not on this sale.' using errcode = 'P0001'; end if;
    perform app.checklist_photo_add((p ->> 'device_id')::uuid, p ->> 'item', v_id, v_staff);
  end if;$$);

-- the shop's photos: the storage key now also comes from the device's own key (uploadObjectKey)
alter table app.resale_photo drop constraint resale_photo_key_check;
alter table app.resale_photo add constraint resale_photo_key_check check (key ~ '^resale/([0-9]{4}/[0-9]{2}/[0-9a-f-]{36}|[0-9a-f]{40})\.(jpg|png)$');
select pg_temp.patch_fn('app.resale_photo_add(jsonb)'::regprocedure,
  $$declare v_id uuid;
begin$$,
  $$declare v_id uuid;
begin
  select id into v_id from app.resale_photo where key = p ->> 'key' and item_id = (p ->> 'item_id')::uuid;
  if found then return jsonb_build_object('ok', true, 'id', v_id); end if;$$);

update app.schema_marker set version = 122, applied_at = now();

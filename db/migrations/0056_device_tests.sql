-- Release 5, part 2: device testing for the phones and tablets we buy.
--   * A checklist engine that knows nothing about phones or sales: templates, items, runs and results, with the rules
--     "nothing is skipped without a reason", "a failed check carries its photo", "a defect photo shows a ruler or coin"
--     and "a check the seller's own test answered differently is tested again". Its grade names every result that
--     lowered it. Another category (rental electronics at check-in and check-out) uses the same tables and functions
--     with its own template and its own subject kind.
--   * The phone template: the seller's self-test (run on the phone being sold, opened from a QR code), and the staff
--     checklist at the bench: identity and locks, every button, biometrics, the screen, back, frame and lens zone by
--     zone, ports, liquid signs, the battery, parts history, accessories and the photo set.
--   * The binding to a sale: the finished staff checklist grades the device and prices it through app.intake_grade
--     (the one pricing rule), the evidence for a price change now names the checks and photos behind it, and the
--     seller signs for the price changes before the payout.
-- New in this build (not in the CarmaCars inventory): the engine and the phone template. The evidence gate and the
-- dispute kit they feed are the release 5 part 1 port (0054).

create or replace function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into app.setting (key, value, label, grp, is_public) values
  ('device_test_required', 'true', 'A phone or tablet is graded through the device test (bulk lists and laptops keep the short grade form)', 'intake', false),
  ('device_test_parts_pct', '50', 'A device graded "for parts" is paid this percent of the Broken price', 'intake', false),
  ('checklist_parts_fails', '3', 'This many failed working checks grade a device "for parts"', 'intake', false),
  ('self_test_days', '14', 'Days a seller self-test link stays open', 'intake', false);

-- ------------------------------------------------------------------ the checklist engine (no phone or sale columns)
create table app.checklist_template (
  id            text primary key check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  title         text not null,
  subject_kind  text not null check (subject_kind ~ '^[a-z][a-z0-9_]{1,39}$'),
  version       integer not null default 1 check (version >= 1),
  created_at    timestamptz not null default now()
);
create table app.checklist_item (
  template_id   text not null references app.checklist_template (id) on delete cascade,
  key           text not null check (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  stage         text not null check (stage in ('self', 'staff')),
  section       text not null,
  sort          integer not null,
  label         text not null check (length(label) between 3 and 160),
  help          text check (help is null or length(help) <= 500),
  widget        text not null check (widget ~ '^[a-z][a-z0-9_]{1,29}$'),
  choices       jsonb not null default '[]' check (jsonb_typeof(choices) = 'array'),
  bands         jsonb check (bands is null or jsonb_typeof(bands) = 'array'),
  blocking      boolean not null default false,
  photo         text not null default 'never' check (photo in ('never', 'on_fail', 'always')),
  scale         boolean not null default false,
  zone          text check (zone is null or zone ~ '^[a-z_]{2,20}$'),
  fail_grade    text check (fail_grade in ('B', 'C', 'D', 'P')),
  applies       jsonb not null default '{}' check (jsonb_typeof(applies) = 'object'),
  mirrors       text,
  effect        text check (effect is null or effect ~ '^[a-z0-9_:]{2,40}$'),
  primary key (template_id, key)
);
create index checklist_item_order on app.checklist_item (template_id, stage, sort);
create table app.checklist_run (
  id               uuid primary key default gen_random_uuid(),
  template_id      text not null references app.checklist_template (id),
  template_version integer not null,
  subject_kind     text not null,
  subject_id       uuid not null,
  stage            text not null check (stage in ('self', 'staff')),
  ctx              jsonb not null default '{}' check (jsonb_typeof(ctx) = 'object'),
  token            text unique check (token is null or token ~ '^[0-9a-f]{32}$'),
  status           text not null default 'open' check (status in ('open', 'done', 'replaced')),
  by_staff         uuid references app.staff (id) on delete set null,
  client           jsonb not null default '{}',
  grade            jsonb,
  started_at       timestamptz not null default now(),
  finished_at      timestamptz
);
create index checklist_run_subject on app.checklist_run (subject_kind, subject_id, stage, started_at desc);
create index checklist_run_template on app.checklist_run (template_id);
create index checklist_run_staff on app.checklist_run (by_staff);
create table app.checklist_result (
  run_id        uuid not null references app.checklist_run (id) on delete cascade,
  item_key      text not null,
  outcome       text not null check (outcome in ('pass', 'fail', 'na', 'skipped', 'unsupported', 'review')),
  choice        text,
  value         jsonb not null default '{}' check (jsonb_typeof(value) = 'object'),
  skip_reason   text check (skip_reason is null or length(skip_reason) between 5 and 300),
  doc_ids       uuid[] not null default '{}' check (cardinality(doc_ids) <= 12),
  scale_shown   boolean not null default false,
  retested      boolean not null default false,
  at            timestamptz not null default now(),
  primary key (run_id, item_key),
  check (outcome <> 'skipped' or skip_reason is not null)
);
alter table app.checklist_template enable row level security;
alter table app.checklist_item enable row level security;
alter table app.checklist_run enable row level security;
alter table app.checklist_result enable row level security;
revoke all on app.checklist_template, app.checklist_item, app.checklist_run, app.checklist_result from public, anon, authenticated;

create function app.checklist_applies(p_applies jsonb, p_ctx jsonb) returns boolean language sql immutable set search_path = '' as $$
  select not exists (select 1 from jsonb_each(p_applies) a where not (a.value @> to_jsonb(p_ctx ->> a.key))) $$;

create function app.checklist_rank(p_grade text) returns integer language sql immutable set search_path = '' as $$
  select case p_grade when 'A' then 1 when 'B' then 2 when 'C' then 3 when 'D' then 4 when 'P' then 5 end $$;

-- the grade one answer stands for: the chosen answer's grade, the band a number falls in, or the item's grade when failed
create function app.checklist_result_grade(i app.checklist_item, r app.checklist_result) returns text language sql immutable set search_path = '' as $$
  select case
    when r.outcome in ('skipped', 'unsupported', 'review') then null
    when r.choice is not null and exists (select 1 from jsonb_array_elements(i.choices) c where c ->> 'id' = r.choice and c ? 'grade') then (select c ->> 'grade' from jsonb_array_elements(i.choices) c where c ->> 'id' = r.choice limit 1)
    when i.bands is not null and (r.value ->> 'number') ~ '^[0-9]{1,6}(\.[0-9]+)?$' then (select b ->> 'grade' from jsonb_array_elements(i.bands) b where (r.value ->> 'number')::numeric >= (b ->> 'min')::numeric order by (b ->> 'min')::numeric desc limit 1)
    when r.outcome = 'fail' then i.fail_grade
    when r.outcome in ('pass', 'na') and (i.fail_grade is not null or i.zone is not null) then 'A'
  end $$;

create function app.checklist_items(p_template text, p_stage text, p_ctx jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', i.key, 'section', i.section, 'label', i.label, 'help', i.help, 'widget', i.widget, 'choices', i.choices, 'blocking', i.blocking, 'photo', i.photo,
    'scale', i.scale, 'zone', i.zone, 'mirrors', i.mirrors, 'bands', i.bands is not null) order by i.sort), '[]'::jsonb)
  from app.checklist_item i where i.template_id = p_template and i.stage = p_stage and app.checklist_applies(i.applies, p_ctx) $$;

-- one answer. The run must be open and the item part of it; a choice item takes one of its answers; a skip needs its
-- reason and a blocking check is never skipped; staff never answer "the browser cannot do this".
create function app.checklist_result_set(p_run uuid, p jsonb) returns void language plpgsql security definer set search_path = app as $$
declare r app.checklist_run; i app.checklist_item; v_out text := p ->> 'outcome'; v_choice text := nullif(p ->> 'choice', ''); c jsonb; v_reason text := nullif(trim(p ->> 'skip_reason'), '');
  v_docs uuid[]; v_val jsonb := coalesce(p -> 'value', '{}'::jsonb);
begin
  select * into r from app.checklist_run where id = p_run for update;
  if r.id is null or r.status <> 'open' then raise exception 'This test is closed. Start a new one.' using errcode = 'P0001'; end if;
  select * into i from app.checklist_item where template_id = r.template_id and key = p ->> 'item' and stage = r.stage;
  if i.key is null or not app.checklist_applies(i.applies, r.ctx) then raise exception 'That check is not part of this test.' using errcode = 'P0001'; end if;
  if v_choice is not null then
    select x into c from jsonb_array_elements(i.choices) x where x ->> 'id' = v_choice;
    if c is null then raise exception 'Choose one of the answers.' using errcode = 'P0001'; end if;
    v_out := c ->> 'outcome';
  elsif i.widget = 'choice' and coalesce(v_out, '') not in ('skipped', 'unsupported', 'review') then
    raise exception 'Choose one of the answers.' using errcode = 'P0001';
  end if;
  if v_out is null or v_out not in ('pass', 'fail', 'na', 'skipped', 'unsupported', 'review') then raise exception 'Say how the check went.' using errcode = 'P0001'; end if;
  if v_out = 'skipped' then
    if i.blocking and r.stage = 'staff' then raise exception 'This check cannot be skipped: %.', i.label using errcode = 'P0001'; end if;
    if length(coalesce(v_reason, '')) < 5 then raise exception 'Say why this check is skipped.' using errcode = 'P0001'; end if;
  else v_reason := null;
  end if;
  if r.stage = 'staff' and v_out in ('unsupported', 'review') then raise exception 'Answer this check, or skip it with a reason.' using errcode = 'P0001'; end if;
  if jsonb_typeof(v_val) <> 'object' or length(v_val::text) > 2000 then raise exception 'That answer is too long.' using errcode = 'P0001'; end if;
  if i.widget in ('text', 'imei', 'number') and v_out = 'pass' and nullif(trim(coalesce(v_val ->> 'text', v_val ->> 'number')), '') is null then raise exception 'Type the value for this check: %.', i.label using errcode = 'P0001'; end if;
  if i.widget = 'number' and v_out = 'pass' and (v_val ->> 'number') !~ '^[0-9]{1,6}(\.[0-9]+)?$' then raise exception 'Type a number for this check: %.', i.label using errcode = 'P0001'; end if;
  if p ? 'doc_ids' then
    if jsonb_typeof(p -> 'doc_ids') <> 'array' or jsonb_array_length(p -> 'doc_ids') > 12 then raise exception 'A check holds 12 photos at most.' using errcode = 'P0001'; end if;
    select coalesce(array_agg(x::uuid), '{}') into v_docs from jsonb_array_elements_text(p -> 'doc_ids') x;
  end if;
  insert into app.checklist_result (run_id, item_key, outcome, choice, value, skip_reason, doc_ids, scale_shown, retested)
  values (r.id, i.key, v_out, v_choice, v_val, left(v_reason, 300), coalesce(v_docs, '{}'), coalesce((p ->> 'scale_shown')::boolean, false), coalesce((p ->> 'retested')::boolean, false))
  on conflict (run_id, item_key) do update set outcome = excluded.outcome, choice = excluded.choice, value = excluded.value, skip_reason = excluded.skip_reason,
    doc_ids = case when v_docs is null then app.checklist_result.doc_ids else excluded.doc_ids end, scale_shown = excluded.scale_shown, retested = excluded.retested, at = now();
end $$;

-- what a staff run still needs before it can finish
create function app.checklist_missing(p_run uuid, p_other uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', x.key, 'label', x.label, 'section', x.section, 'need', x.need) order by x.sort), '[]'::jsonb)
  from (
    select i.key, i.label, i.section, i.sort, case
      when r.item_key is null then 'an answer'
      when i.photo = 'always' and r.outcome in ('pass', 'fail') and cardinality(r.doc_ids) = 0 then 'its photo'
      when i.photo = 'on_fail' and r.outcome = 'fail' and cardinality(r.doc_ids) = 0 then 'a photo of the problem'
      when i.scale and r.outcome = 'fail' and not r.scale_shown then 'a ruler or coin in the photo for scale'
      when i.mirrors is not null and r.outcome in ('pass', 'fail') and o.outcome in ('pass', 'fail') and o.outcome <> r.outcome and not r.retested then 'a second test (the seller''s own test said otherwise)'
    end need
    from app.checklist_run run join app.checklist_item i on i.template_id = run.template_id and i.stage = run.stage and app.checklist_applies(i.applies, run.ctx)
      left join app.checklist_result r on r.run_id = run.id and r.item_key = i.key
      left join app.checklist_result o on o.run_id = p_other and o.item_key = i.mirrors
    where run.id = p_run) x where x.need is not null $$;

-- the grade of a run: the worst zone or working check decides; each result that lowered it is named with its photos.
-- p_other is the other stage's run for the same subject (the seller's self-test beside the staff checklist).
create function app.checklist_grade(p_run uuid, p_other uuid default null) returns jsonb language sql stable security definer set search_path = app as $$
  with x as (
    select i.key, i.section, i.label, i.zone, i.blocking, i.sort, i.mirrors, i.effect, r.outcome, r.choice, r.value, r.skip_reason, r.doc_ids, app.checklist_result_grade(i, r) g,
      (select c ->> 'label' from jsonb_array_elements(i.choices) c where c ->> 'id' = r.choice limit 1) answer
    from app.checklist_run run join app.checklist_item i on i.template_id = run.template_id and i.stage = run.stage join app.checklist_result r on r.run_id = run.id and r.item_key = i.key
    where run.id = p_run),
  f as (select count(*) filter (where zone is null and g = 'D') d_fails, max(app.checklist_rank(g)) worst from x)
  select jsonb_build_object(
    'overall', case when f.worst is null then null when f.worst < 5 and f.d_fails >= app.setting_num('checklist_parts_fails', 3) then 'P' else (array['A', 'B', 'C', 'D', 'P'])[f.worst] end,
    'zones', coalesce((select jsonb_object_agg(z.zone, (array['A', 'B', 'C', 'D', 'P'])[z.w]) from (select zone, max(app.checklist_rank(g)) w from x where zone is not null and g is not null group by zone) z), '{}'::jsonb),
    'working', case when exists (select 1 from x where zone is null and outcome = 'fail' and g is not null) then 'fail' else 'pass' end,
    'blocked', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'effect', effect, 'doc_ids', to_jsonb(doc_ids)) order by sort) from x where blocking and outcome = 'fail'), '[]'::jsonb),
    'drivers', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'section', section, 'label', label, 'zone', zone, 'grade', g, 'found', coalesce(answer, value ->> 'number', 'Failed'), 'doc_ids', to_jsonb(doc_ids)) order by sort)
      from x where g is not null and g <> 'A'), '[]'::jsonb),
    'failed', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'found', coalesce(answer, 'Failed')) order by sort) from x where outcome = 'fail'), '[]'::jsonb),
    'skipped', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'reason', skip_reason) order by sort) from x where outcome = 'skipped'), '[]'::jsonb),
    'not_possible', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label) order by sort) from x where outcome in ('unsupported', 'review')), '[]'::jsonb),
    'differences', coalesce((select jsonb_agg(jsonb_build_object('key', x.key, 'label', x.label, 'here', x.outcome, 'other', o.outcome) order by x.sort)
      from x join app.checklist_result o on o.run_id = p_other and o.item_key = x.mirrors where x.outcome in ('pass', 'fail') and o.outcome in ('pass', 'fail') and o.outcome <> x.outcome), '[]'::jsonb),
    'counts', jsonb_build_object('pass', (select count(*) from x where outcome = 'pass'), 'fail', (select count(*) from x where outcome = 'fail'), 'skipped', (select count(*) from x where outcome = 'skipped'),
      'not_possible', (select count(*) from x where outcome in ('unsupported', 'review')), 'answered', (select count(*) from x)))
  from f $$;

create function app.checklist_finish(p_run uuid, p_other uuid default null) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.checklist_run; v_miss jsonb; g jsonb;
begin
  select * into r from app.checklist_run where id = p_run for update;
  if r.id is null or r.status <> 'open' then raise exception 'This test is closed. Start a new one.' using errcode = 'P0001'; end if;
  if r.stage = 'staff' then
    v_miss := app.checklist_missing(r.id, p_other);
    if jsonb_array_length(v_miss) > 0 then
      raise exception '% checks are not complete. First: %.', jsonb_array_length(v_miss), (select string_agg((m ->> 'label') || ' needs ' || (m ->> 'need'), '; ') from (select m from jsonb_array_elements(v_miss) m limit 4) q) using errcode = 'P0001';
    end if;
  end if;
  g := app.checklist_grade(r.id, p_other);
  update app.checklist_run set status = 'done', finished_at = now(), grade = g where id = r.id;
  return g;
end $$;

-- every answer of a run, for a results page. Identity numbers show their last four characters only.
create function app.checklist_results_view(p_run uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', i.key, 'section', i.section, 'label', i.label, 'outcome', r.outcome, 'grade', app.checklist_result_grade(i, r), 'reason', r.skip_reason, 'doc_ids', to_jsonb(r.doc_ids),
    'found', coalesce((select c ->> 'label' from jsonb_array_elements(i.choices) c where c ->> 'id' = r.choice limit 1),
      case when i.effect in ('imei', 'imei2', 'serial') and r.value ? 'text' then 'ends ' || right(r.value ->> 'text', 4) when i.widget = 'text' then left(r.value ->> 'text', 80) else r.value ->> 'number' end)) order by i.sort), '[]'::jsonb)
  from app.checklist_run run join app.checklist_item i on i.template_id = run.template_id and i.stage = run.stage join app.checklist_result r on r.run_id = run.id and r.item_key = i.key where run.id = p_run $$;

-- ------------------------------------------------------------------ the phone template
insert into app.checklist_template (id, title, subject_kind) values ('phone', 'Phone and tablet device test', 'sale_device');

create function pg_temp.cs(p text) returns jsonb language sql immutable as $$
  select case p
    when 'glass' then '[{"id":"none","label":"No marks","outcome":"pass","grade":"A"},{"id":"light","label":"Light scratches","outcome":"fail","grade":"B"},{"id":"deep","label":"Deep scratches you can feel","outcome":"fail","grade":"C"},{"id":"chip","label":"Chip","outcome":"fail","grade":"D"},{"id":"crack","label":"Crack","outcome":"fail","grade":"D"}]'
    when 'frame' then '[{"id":"none","label":"No marks","outcome":"pass","grade":"A"},{"id":"scuff","label":"Light scuff","outcome":"fail","grade":"B"},{"id":"dent","label":"Dent, ding or worn","outcome":"fail","grade":"C"},{"id":"bad","label":"Deep gouge or badly damaged","outcome":"fail","grade":"D"}]'
    when 'optional' then '[{"id":"works","label":"Works","outcome":"pass"},{"id":"fails","label":"Does not work","outcome":"fail"},{"id":"absent","label":"Not on this model","outcome":"na"}]'
    when 'lock' then '[{"id":"off","label":"Off or removed","outcome":"pass"},{"id":"on","label":"Still on","outcome":"fail"}]'
    when 'lock_opt' then '[{"id":"off","label":"Off or removed","outcome":"pass"},{"id":"on","label":"Still on","outcome":"fail"},{"id":"absent","label":"Not this kind of device","outcome":"na"}]'
    when 'yesno' then '[{"id":"yes","label":"In the box","outcome":"pass"},{"id":"no","label":"Not included","outcome":"fail"}]'
    when 'burn' then '[{"id":"none","label":"No ghost image","outcome":"pass","grade":"A"},{"id":"faint","label":"A faint ghost image","outcome":"fail","grade":"C"},{"id":"strong","label":"A clear ghost image","outcome":"fail","grade":"D"}]'
    when 'lens' then '[{"id":"none","label":"No marks","outcome":"pass","grade":"A"},{"id":"scratch","label":"Scratched","outcome":"fail","grade":"C"},{"id":"crack","label":"Cracked","outcome":"fail","grade":"D"}]'
    when 'port' then '[{"id":"clean","label":"Clean and firm","outcome":"pass","grade":"A"},{"id":"debris","label":"Debris, cleaned out","outcome":"pass","grade":"A"},{"id":"worn","label":"Worn, loose or damaged","outcome":"fail","grade":"D"}]'
    when 'parts' then '[{"id":"genuine","label":"Genuine parts or no service history","outcome":"pass","grade":"A"},{"id":"unknown","label":"Unknown or non-genuine part listed","outcome":"fail","grade":"C"},{"id":"absent","label":"This model does not show it","outcome":"na"}]'
    when 'screen_part' then '[{"id":"genuine","label":"Original screen","outcome":"pass","grade":"A"},{"id":"replaced","label":"Replaced with a non-genuine screen","outcome":"fail","grade":"C"}]'
    when 'model' then '[{"id":"match","label":"Model and storage match the offer","outcome":"pass"},{"id":"differ","label":"A different model or storage","outcome":"fail"}]'
    when 'carrier' then '[{"id":"unlocked","label":"Unlocked","outcome":"pass"},{"id":"locked","label":"Locked to a carrier","outcome":"fail"}]'
    when 'blacklist' then '[{"id":"clear","label":"Clear","outcome":"pass"},{"id":"flagged","label":"Blacklisted, lost, stolen or money owing","outcome":"fail"},{"id":"auto","label":"The automatic check records it","outcome":"na"}]'
    when 'jack' then '[{"id":"works","label":"Sound plays through the jack","outcome":"pass"},{"id":"fails","label":"No sound through the jack","outcome":"fail"},{"id":"absent","label":"This phone has no headphone jack","outcome":"na"}]'
    when 'wireless' then '[{"id":"works","label":"It charges on a wireless pad","outcome":"pass"},{"id":"fails","label":"It does not charge on a pad","outcome":"fail"},{"id":"absent","label":"This model has no wireless charging","outcome":"na"}]'
    when 'storage' then '[{"id":"s32","label":"32 GB or less","outcome":"pass"},{"id":"s64","label":"64 GB","outcome":"pass"},{"id":"s128","label":"128 GB","outcome":"pass"},{"id":"s256","label":"256 GB","outcome":"pass"},{"id":"s512","label":"512 GB","outcome":"pass"},{"id":"s1024","label":"1 TB or more","outcome":"pass"}]'
    else '[]' end::jsonb $$;

-- the seller's self-test: each row names the test the page runs (widget)
insert into app.checklist_item (template_id, key, stage, section, sort, label, help, widget, choices, bands, fail_grade, applies, effect) values
  ('phone', 'touch_grid', 'self', 'Display', 110, 'Touch works on every part of the screen', 'Drag a finger over every square until the whole screen is filled.', 'touch_grid', '[]', null, 'D', '{}', null),
  ('phone', 'multi_touch', 'self', 'Display', 120, 'The screen feels several fingers at once', 'Put five fingers on the screen together.', 'multi_touch', '[]', null, 'D', '{}', null),
  ('phone', 'dead_pixels', 'self', 'Display', 130, 'No dead or stuck pixels, no lines', 'The screen fills with one colour at a time. Look for dots, lines or dark patches.', 'pixels', '[]', null, 'D', '{}', null),
  ('phone', 'burn_in', 'self', 'Display', 140, 'No burn-in or ghost image', 'On the grey screen, look for the faint outline of a keyboard or icons.', 'burn_in', pg_temp.cs('burn'), null, null, '{}', null),
  ('phone', 'brightness', 'self', 'Display', 150, 'Brightness goes from dim to full, and adjusts by itself', 'Slide the brightness down and up, then cover the top of the phone with your hand.', 'brightness', '[]', null, 'D', '{}', null),
  ('phone', 'speaker', 'self', 'Sound', 210, 'The bottom speaker is loud and clear', 'Turn the volume up. A tone plays.', 'speaker', '[]', null, 'D', '{}', null),
  ('phone', 'earpiece', 'self', 'Sound', 220, 'The earpiece is clear on a call', 'Call your voicemail and hold the phone to your ear.', 'earpiece', '[]', null, 'D', '{}', null),
  ('phone', 'mic', 'self', 'Sound', 230, 'The microphone records your voice', 'Say a few words. The recording plays back.', 'mic', '[]', null, 'D', '{}', null),
  ('phone', 'video_mic', 'self', 'Sound', 240, 'The second microphone records with video', 'A short video is recorded with the back camera and played back with its sound.', 'video', '[]', null, 'D', '{}', null),
  ('phone', 'headphone', 'self', 'Sound', 250, 'The headphone jack works', 'Plug in wired headphones if the phone has a jack.', 'choice', pg_temp.cs('jack'), null, 'D', '{}', null),
  ('phone', 'camera_back', 'self', 'Cameras', 310, 'Every back camera lens gives a sharp picture', 'Each lens opens in turn. Point it at something close, then something far.', 'camera_back', '[]', null, 'D', '{}', null),
  ('phone', 'camera_front', 'self', 'Cameras', 320, 'The front camera gives a sharp picture', null, 'camera_front', '[]', null, 'D', '{}', null),
  ('phone', 'flash', 'self', 'Cameras', 330, 'The flash lights', null, 'flash', '[]', null, 'D', '{}', null),
  ('phone', 'motion', 'self', 'Sensors', 410, 'The motion sensors follow the phone', 'Tilt the phone to roll the dot onto each target.', 'motion', '[]', null, 'D', '{}', null),
  ('phone', 'compass', 'self', 'Sensors', 420, 'The compass turns with the phone', 'Lay the phone flat and turn it a half circle.', 'compass', '[]', null, 'D', '{}', null),
  ('phone', 'proximity', 'self', 'Sensors', 430, 'The screen turns off against your ear', 'During the voicemail call, cover the top of the screen with your hand.', 'proximity', '[]', null, 'D', '{}', null),
  ('phone', 'gps', 'self', 'Sensors', 440, 'Location finds the phone', 'Only how exact the fix is gets saved, never where you are.', 'gps', '[]', null, 'D', '{}', null),
  ('phone', 'vibration', 'self', 'Sensors', 450, 'The phone vibrates', null, 'vibration', '[]', null, 'D', '{}', null),
  ('phone', 'wifi', 'self', 'Connections', 510, 'Wi-Fi connects', null, 'wifi', '[]', null, 'D', '{}', null),
  ('phone', 'mobile_data', 'self', 'Connections', 520, 'A SIM is read and mobile data works', 'Check the SIM tray is in the phone. Turn Wi-Fi off for this step if you have a SIM.', 'mobile_data', '[]', null, 'D', '{}', null),
  ('phone', 'bluetooth', 'self', 'Connections', 530, 'Bluetooth finds another device', 'Turn Bluetooth on in Settings and look for any speaker, watch or car in the list.', 'bluetooth', '[]', null, 'D', '{}', null),
  ('phone', 'nfc', 'self', 'Connections', 540, 'NFC is working', 'Tap to pay and transit cards use it.', 'nfc', '[]', null, 'D', '{"os": ["android"]}', null),
  ('phone', 'charging', 'self', 'Charging', 610, 'The phone charges from a cable', 'Plug the charger in.', 'charging', '[]', null, 'D', '{}', null),
  ('phone', 'wireless_charging', 'self', 'Charging', 620, 'Wireless charging works', null, 'choice', pg_temp.cs('wireless'), null, 'D', '{}', null),
  ('phone', 'battery_shot', 'self', 'Battery and identity', 710, 'Battery health', 'iPhone: Settings, Battery, Battery Health. Android: the battery page in Settings or an AccuBattery screen. Take a screenshot and add it here.', 'battery_shot', '[]', '[{"min": 85, "grade": "A"}, {"min": 80, "grade": "B"}, {"min": 0, "grade": "C"}]', null, '{}', null),
  ('phone', 'imei_shot', 'self', 'Battery and identity', 720, 'The IMEI of this phone', 'Dial *#06#, take a screenshot of the numbers and add it here.', 'imei_shot', '[]', null, null, '{}', 'imei'),
  ('phone', 'storage', 'self', 'Battery and identity', 730, 'Storage size', 'Settings, General, About (iPhone) or Settings, Storage (Android).', 'choice', pg_temp.cs('storage'), null, null, '{}', null);

-- the staff checklist at the bench
insert into app.checklist_item (template_id, key, stage, section, sort, label, help, widget, choices, bands, blocking, photo, scale, zone, fail_grade, applies, mirrors, effect) values
  ('phone', 'id_imei', 'staff', 'Identity and locks', 1010, 'IMEI (dial *#06#)', 'Type the 15 digits shown on the screen.', 'imei', '[]', null, true, 'always', false, null, null, '{}', null, 'imei'),
  ('phone', 'id_imei2', 'staff', 'Identity and locks', 1020, 'Second IMEI', 'Dual SIM and eSIM phones show two. Skip the typing with "Not on this model" on a single SIM phone.', 'imei', '[{"id":"absent","label":"Not on this model","outcome":"na"}]', null, false, 'never', false, null, null, '{}', null, 'imei2'),
  ('phone', 'id_serial', 'staff', 'Identity and locks', 1030, 'Serial number', 'Settings, General, About, or Settings, About phone.', 'text', '[]', null, true, 'never', false, null, null, '{}', null, 'serial'),
  ('phone', 'id_imei_match', 'staff', 'Identity and locks', 1040, 'The IMEI on the screen matches the tray or back, and the seller''s screenshot', null, 'confirm', '[]', null, true, 'on_fail', false, null, null, '{}', 'imei_shot', 'mismatch'),
  ('phone', 'id_model_number', 'staff', 'Identity and locks', 1050, 'Model number from Settings', 'The model number decides the price. Photograph the About screen.', 'text', '[]', null, true, 'always', false, null, null, '{}', null, null),
  ('phone', 'id_model_match', 'staff', 'Identity and locks', 1060, 'Model and storage', null, 'choice', pg_temp.cs('model'), null, true, 'on_fail', false, null, null, '{}', 'storage', 'reprice'),
  ('phone', 'id_colour', 'staff', 'Identity and locks', 1070, 'Colour', null, 'text', '[]', null, false, 'never', false, null, null, '{}', null, null),
  ('phone', 'id_carrier', 'staff', 'Identity and locks', 1080, 'Carrier lock', 'Settings, General, About, Carrier Lock, or try a SIM from another carrier.', 'choice', pg_temp.cs('carrier'), null, true, 'on_fail', false, null, null, '{}', null, 'carrier_lock'),
  ('phone', 'id_blacklist', 'staff', 'Identity and locks', 1090, 'Blacklist, lost or stolen, and money owing', null, 'choice', pg_temp.cs('blacklist'), null, true, 'on_fail', false, null, null, '{}', null, 'blacklist'),
  ('phone', 'id_activation_lock', 'staff', 'Identity and locks', 1100, 'Find My and iCloud Activation Lock', null, 'choice', pg_temp.cs('lock'), null, true, 'on_fail', false, null, null, '{"os": ["ios"]}', null, 'lock:activation_lock'),
  ('phone', 'id_frp', 'staff', 'Identity and locks', 1110, 'Google account lock (factory reset protection)', null, 'choice', pg_temp.cs('lock'), null, true, 'on_fail', false, null, null, '{"os": ["android"]}', null, 'lock:activation_lock'),
  ('phone', 'id_samsung_lock', 'staff', 'Identity and locks', 1120, 'Samsung reactivation lock', null, 'choice', pg_temp.cs('lock_opt'), null, true, 'on_fail', false, null, null, '{"os": ["android"]}', null, 'lock:activation_lock'),
  ('phone', 'id_mdm', 'staff', 'Identity and locks', 1130, 'Company or school management (MDM)', 'Settings, General, VPN and Device Management, or the setup screen says the device is managed.', 'choice', pg_temp.cs('lock'), null, true, 'on_fail', false, null, null, '{}', null, 'lock:managed'),
  ('phone', 'id_signed_out', 'staff', 'Identity and locks', 1140, 'Accounts and passcode', 'No Apple, Google or Samsung account is signed in and no passcode is set.', 'choice', pg_temp.cs('lock'), null, true, 'on_fail', false, null, null, '{}', null, 'lock:passcode'),
  ('phone', 'id_reset', 'staff', 'Identity and locks', 1150, 'Factory reset done at handover', 'The phone shows the first setup screen, or you erased it now.', 'confirm', '[]', null, false, 'never', false, null, null, '{}', null, 'wiped'),

  ('phone', 'fn_power', 'staff', 'Buttons and biometrics', 2010, 'The phone turns on and starts up', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'P', '{}', null, null),
  ('phone', 'btn_power', 'staff', 'Buttons and biometrics', 2020, 'Power or side button: pressed, and the screen answered', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_vol_up', 'staff', 'Buttons and biometrics', 2030, 'Volume up: pressed, and the volume bar moved', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_vol_down', 'staff', 'Buttons and biometrics', 2040, 'Volume down: pressed, and the volume bar moved', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_mute', 'staff', 'Buttons and biometrics', 2050, 'Mute switch or Action button', null, 'choice', pg_temp.cs('optional'), null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_home', 'staff', 'Buttons and biometrics', 2060, 'Home button', null, 'choice', pg_temp.cs('optional'), null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_camera', 'staff', 'Buttons and biometrics', 2070, 'Camera Control button', null, 'choice', pg_temp.cs('optional'), null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'btn_spen', 'staff', 'Buttons and biometrics', 2080, 'S Pen: present, writes, and its button works', null, 'choice', pg_temp.cs('optional'), null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'bio_unlock', 'staff', 'Buttons and biometrics', 2090, 'Face ID, Touch ID or fingerprint: enrolled a test face or finger and unlocked with it', 'Remove the test face or finger after.', 'choice', pg_temp.cs('optional'), null, false, 'on_fail', false, null, 'D', '{}', null, null),

  ('phone', 'fn_touch', 'staff', 'Working checks', 3010, 'Touch works on every part of the screen', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', 'touch_grid', null),
  ('phone', 'fn_display', 'staff', 'Working checks', 3020, 'No dead pixels, lines or dark patches on white, black, red, green and blue', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', 'dead_pixels', null),
  ('phone', 'fn_speaker', 'staff', 'Working checks', 3030, 'Bottom speaker', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'speaker', null),
  ('phone', 'fn_earpiece', 'staff', 'Working checks', 3040, 'Earpiece', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'earpiece', null),
  ('phone', 'fn_mic', 'staff', 'Working checks', 3050, 'Both microphones (a voice memo and a video)', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'mic', null),
  ('phone', 'fn_camera_back', 'staff', 'Working checks', 3060, 'Back cameras: every lens, focus near and far', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', 'camera_back', null),
  ('phone', 'fn_camera_front', 'staff', 'Working checks', 3070, 'Front camera', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', 'camera_front', null),
  ('phone', 'fn_flash', 'staff', 'Working checks', 3080, 'Flash', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'flash', null),
  ('phone', 'fn_vibration', 'staff', 'Working checks', 3090, 'Vibration', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'vibration', null),
  ('phone', 'fn_wifi', 'staff', 'Working checks', 3100, 'Wi-Fi', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'wifi', null),
  ('phone', 'fn_sim', 'staff', 'Working checks', 3110, 'A test SIM is read and gets signal', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'mobile_data', null),
  ('phone', 'fn_bluetooth', 'staff', 'Working checks', 3120, 'Bluetooth', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'bluetooth', null),
  ('phone', 'fn_sensors', 'staff', 'Working checks', 3130, 'Rotation, compass and the screen turning off on a call', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'motion', null),
  ('phone', 'fn_charging', 'staff', 'Working checks', 3140, 'Charges from a cable', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', 'charging', null),
  ('phone', 'fn_wireless', 'staff', 'Working checks', 3150, 'Wireless charging', null, 'choice', pg_temp.cs('wireless'), null, false, 'never', false, null, 'D', '{}', 'wireless_charging', null),

  ('phone', 'scr_tl', 'staff', 'Screen glass', 4010, 'Screen, top left', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_tr', 'staff', 'Screen glass', 4020, 'Screen, top right', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_ml', 'staff', 'Screen glass', 4030, 'Screen, middle left', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_mr', 'staff', 'Screen glass', 4040, 'Screen, middle right', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_bl', 'staff', 'Screen glass', 4050, 'Screen, bottom left', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_br', 'staff', 'Screen glass', 4060, 'Screen, bottom right', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'screen', null, '{}', null, null),
  ('phone', 'scr_lifting', 'staff', 'Screen glass', 4070, 'The screen sits flat in the frame (no lifting)', null, 'confirm', '[]', null, false, 'on_fail', false, 'screen', 'D', '{}', null, null),
  ('phone', 'scr_pressure', 'staff', 'Screen glass', 4080, 'No pressure marks or white spots', null, 'confirm', '[]', null, false, 'on_fail', false, 'screen', 'D', '{}', null, null),
  ('phone', 'scr_lines', 'staff', 'Screen glass', 4090, 'No lines across the picture', null, 'confirm', '[]', null, false, 'on_fail', false, 'screen', 'D', '{}', null, null),
  ('phone', 'scr_colour', 'staff', 'Screen glass', 4100, 'No discolouration or tint', null, 'confirm', '[]', null, false, 'on_fail', false, 'screen', 'C', '{}', null, null),
  ('phone', 'scr_part', 'staff', 'Screen glass', 4110, 'The screen is the original part', 'A non-genuine screen often has no True Tone, a thicker edge or a warning in Settings.', 'choice', pg_temp.cs('screen_part'), null, false, 'on_fail', false, 'screen', null, '{}', null, null),

  ('phone', 'back_top', 'staff', 'Back and frame', 5010, 'Back, top third', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'back', null, '{}', null, null),
  ('phone', 'back_mid', 'staff', 'Back and frame', 5020, 'Back, middle third', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'back', null, '{}', null, null),
  ('phone', 'back_low', 'staff', 'Back and frame', 5030, 'Back, bottom third', null, 'choice', pg_temp.cs('glass'), null, false, 'on_fail', true, 'back', null, '{}', null, null),
  ('phone', 'frm_c_tl', 'staff', 'Back and frame', 5040, 'Corner, top left', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_c_tr', 'staff', 'Back and frame', 5050, 'Corner, top right', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_c_bl', 'staff', 'Back and frame', 5060, 'Corner, bottom left', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_c_br', 'staff', 'Back and frame', 5070, 'Corner, bottom right', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_e_top', 'staff', 'Back and frame', 5080, 'Edge, top', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_e_bottom', 'staff', 'Back and frame', 5090, 'Edge, bottom', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_e_left', 'staff', 'Back and frame', 5100, 'Edge, left', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_e_right', 'staff', 'Back and frame', 5110, 'Edge, right', null, 'choice', pg_temp.cs('frame'), null, false, 'on_fail', true, 'frame', null, '{}', null, null),
  ('phone', 'frm_bend', 'staff', 'Back and frame', 5120, 'The phone lies flat on the bench (not bent)', null, 'confirm', '[]', null, false, 'on_fail', false, 'frame', 'D', '{}', null, null),
  ('phone', 'frm_gaps', 'staff', 'Back and frame', 5130, 'No gap between the frame and the glass', null, 'confirm', '[]', null, false, 'on_fail', false, 'frame', 'D', '{}', null, null),
  ('phone', 'frm_screws', 'staff', 'Back and frame', 5140, 'No screw is missing or chewed', null, 'confirm', '[]', null, false, 'on_fail', false, 'frame', 'C', '{}', null, null),

  ('phone', 'lens_glass', 'staff', 'Camera lens and ports', 6010, 'Camera lens glass', null, 'choice', pg_temp.cs('lens'), null, false, 'on_fail', true, 'lens', null, '{}', null, null),
  ('phone', 'lens_dust', 'staff', 'Camera lens and ports', 6020, 'No dust inside the camera lens', null, 'confirm', '[]', null, false, 'on_fail', false, 'lens', 'C', '{}', null, null),
  ('phone', 'port_charge', 'staff', 'Camera lens and ports', 6030, 'Charging port', 'Look inside with a light, and wiggle a cable.', 'choice', pg_temp.cs('port'), null, false, 'on_fail', false, null, null, '{}', null, null),
  ('phone', 'port_sim', 'staff', 'Camera lens and ports', 6040, 'The SIM tray is present and its colour matches', null, 'confirm', '[]', null, false, 'on_fail', false, 'frame', 'C', '{}', null, null),
  ('phone', 'port_mesh', 'staff', 'Camera lens and ports', 6050, 'Speaker and earpiece mesh is whole and clear', null, 'confirm', '[]', null, false, 'on_fail', false, 'frame', 'C', '{}', null, null),

  ('phone', 'liq_lci', 'staff', 'Liquid and battery', 7010, 'The liquid indicator in the SIM slot is white or silver', 'Red or pink means liquid got in.', 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'liq_corrosion', 'staff', 'Liquid and battery', 7020, 'No corrosion in the ports or on the SIM tray', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'liq_fog', 'staff', 'Liquid and battery', 7030, 'No fogging under the camera glass or the screen', null, 'confirm', '[]', null, false, 'on_fail', false, null, 'D', '{}', null, null),
  ('phone', 'bat_health', 'staff', 'Liquid and battery', 7040, 'Battery health, percent', 'iPhone: Settings, Battery, Battery Health. Android: the diagnostic or battery page. Photograph the screen.', 'number', '[]', '[{"min": 85, "grade": "A"}, {"min": 80, "grade": "B"}, {"min": 0, "grade": "C"}]', false, 'always', false, null, null, '{}', 'battery_shot', null),
  ('phone', 'bat_cycles', 'staff', 'Liquid and battery', 7050, 'Battery cycle count', null, 'number', '[{"id":"absent","label":"This model does not show it","outcome":"na"}]', null, false, 'never', false, null, null, '{}', null, null),
  ('phone', 'bat_swelling', 'staff', 'Liquid and battery', 7060, 'The battery is not swollen (the screen and back are not pushed out)', 'A swollen battery is a fire risk. Put the phone in the battery bin and tell an Admin.', 'confirm', '[]', null, false, 'on_fail', false, null, 'P', '{}', null, null),
  ('phone', 'bat_heat', 'staff', 'Liquid and battery', 7070, 'The phone stays cool after ten minutes on charge', null, 'confirm', '[]', null, false, 'never', false, null, 'D', '{}', null, null),

  ('phone', 'parts_history', 'staff', 'Parts and accessories', 8010, 'Parts and service history', 'iPhone: Settings, General, About, Parts and Service History. Photograph it when a part is listed.', 'choice', pg_temp.cs('parts'), null, false, 'on_fail', false, null, null, '{"os": ["ios"]}', null, null),
  ('phone', 'parts_android', 'staff', 'Parts and accessories', 8020, 'Model and part checks', 'Samsung: the Members diagnostics and the model code on the back match the About screen.', 'choice', pg_temp.cs('parts'), null, false, 'on_fail', false, null, null, '{"os": ["android"]}', null, null),
  ('phone', 'acc_box', 'staff', 'Parts and accessories', 8030, 'Original box', null, 'choice', pg_temp.cs('yesno'), null, false, 'never', false, null, null, '{}', null, 'accessory:box'),
  ('phone', 'acc_charger', 'staff', 'Parts and accessories', 8040, 'Charger', null, 'choice', pg_temp.cs('yesno'), null, false, 'never', false, null, null, '{}', null, 'accessory:charger'),
  ('phone', 'acc_cable', 'staff', 'Parts and accessories', 8050, 'Cable', null, 'choice', pg_temp.cs('yesno'), null, false, 'never', false, null, null, '{}', null, null),
  ('phone', 'acc_case', 'staff', 'Parts and accessories', 8060, 'Case', null, 'choice', pg_temp.cs('yesno'), null, false, 'never', false, null, null, '{}', null, null),

  ('phone', 'ph_front', 'staff', 'Photo set', 9010, 'Photo: front, screen on', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_back', 'staff', 'Photo set', 9020, 'Photo: back', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_e_top', 'staff', 'Photo set', 9030, 'Photo: top edge', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_e_bottom', 'staff', 'Photo set', 9040, 'Photo: bottom edge', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_e_left', 'staff', 'Photo set', 9050, 'Photo: left edge', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_e_right', 'staff', 'Photo set', 9060, 'Photo: right edge', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_c_tl', 'staff', 'Photo set', 9070, 'Photo: top left corner', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_c_tr', 'staff', 'Photo set', 9080, 'Photo: top right corner', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_c_bl', 'staff', 'Photo set', 9090, 'Photo: bottom left corner', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_c_br', 'staff', 'Photo set', 9100, 'Photo: bottom right corner', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null),
  ('phone', 'ph_camera', 'staff', 'Photo set', 9110, 'Photo: camera lenses, close up', null, 'photo', '[]', null, false, 'always', false, null, null, '{}', null, null);

-- ------------------------------------------------------------------ the binding to a sale
alter table app.sale_device add column accessory_cut_cents integer not null default 0 check (accessory_cut_cents >= 0);
alter table app.document drop constraint document_kind_check;
alter table app.document add constraint document_kind_check check (kind in ('id_front', 'id_back', 'device_photo', 'intake_photo', 'label', 'return_label', 'bulk_list', 'other', 'test_shot'));

-- which devices are graded through the device test: phones and tablets on a seller's own sale
create function app.device_test_ctx(d app.sale_device) returns jsonb language sql stable security definer set search_path = app as $$
  select case when m.type_id in ('iphone', 'ipad') then '{"os": "ios"}'::jsonb when m.type_id in ('samsung-galaxy', 'google-pixel', 'other-android') then '{"os": "android"}'::jsonb end from app.device_model m where m.id = d.model_id $$;
create function app.device_test_needed(d app.sale_device, s app.sale) returns boolean language sql stable security definer set search_path = app as $$
  select app.setting_bool('device_test_required', true) and s.kind <> 'bulk' and not d.missing and app.device_test_ctx(d) is not null $$;
create function app.device_test_run(p_device uuid, p_stage text, p_status text[]) returns app.checklist_run language sql stable security definer set search_path = app as $$
  select r from app.checklist_run r where r.subject_kind = 'sale_device' and r.subject_id = p_device and r.stage = p_stage and r.status = any (p_status) order by (r.status = 'done') desc, r.started_at desc limit 1 $$;

-- photos named by an answer must be photos of this very sale
create function app.device_test_docs_ok(p_sale uuid, p jsonb, p_kind text) returns void language plpgsql stable security definer set search_path = app as $$
begin
  if p ? 'doc_ids' and jsonb_typeof(p -> 'doc_ids') = 'array' and exists (select 1 from jsonb_array_elements_text(p -> 'doc_ids') x
      where x !~ '^[0-9a-f-]{36}$' or not exists (select 1 from app.document o where o.id = x::uuid and o.sale_id = p_sale and o.kind = p_kind and o.purged_at is null)) then
    raise exception 'That photo is not on this sale.' using errcode = 'P0001';
  end if;
end $$;

-- the seller's self-test: started from the sale (private link or account), then run by its own link on the phone being sold
create function app.self_test_start(p_sale uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare s app.sale; d app.sale_device; v_ctx jsonb; v_token text := replace(gen_random_uuid()::text, '-', '');
begin
  select * into s from app.sale where id = p_sale for update;
  if s.id is null then raise exception 'That sale was not found.' using errcode = 'P0001'; end if;
  if s.status not in ('offered', 'accepted', 'label_sent', 'dropoff_booked') then raise exception 'The self-test is for a phone you still have. This sale has moved on.' using errcode = 'P0001'; end if;
  select * into d from app.sale_device where sale_id = s.id and n = coalesce((p ->> 'n')::integer, 1);
  v_ctx := app.device_test_ctx(d);
  if d.id is null or v_ctx is null or s.kind = 'bulk' then raise exception 'The self-test is for phones and tablets.' using errcode = 'P0001'; end if;
  if (select count(*) from app.checklist_run where subject_kind = 'sale_device' and subject_id = d.id and stage = 'self' and started_at > now() - interval '1 day') >= 6 then
    raise exception 'This phone was tested several times today. Use the last test, or write to us.' using errcode = 'P0001';
  end if;
  update app.checklist_run set status = 'replaced', token = null where subject_kind = 'sale_device' and subject_id = d.id and stage = 'self' and status = 'open';
  insert into app.checklist_run (template_id, template_version, subject_kind, subject_id, stage, ctx, token)
  values ('phone', (select version from app.checklist_template where id = 'phone'), 'sale_device', d.id, 'self', v_ctx, v_token);
  perform app.live_bump(array['sales']);
  return jsonb_build_object('ok', true, 'token', v_token);
end $$;

create function app.self_test_open(p_token text) returns app.checklist_run language sql stable security definer set search_path = app as $$
  select r from app.checklist_run r where p_token ~ '^[0-9a-f]{32}$' and r.token = p_token and r.stage = 'self' and r.subject_kind = 'sale_device'
    and r.started_at > now() - make_interval(days => greatest(app.setting_num('self_test_days', 14)::integer, 1)) $$;

-- what the test page shows: the model, the tests and the answers so far. No name, address, price or sale link.
create function app.self_test_get(p_token text) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('status', r.status, 'model_name', d.model_name, 'os', r.ctx ->> 'os', 'items', app.checklist_items(r.template_id, 'self', r.ctx),
    'results', coalesce((select jsonb_object_agg(x.item_key, jsonb_build_object('outcome', x.outcome, 'choice', x.choice)) from app.checklist_result x where x.run_id = r.id), '{}'::jsonb),
    'grade', case when r.status = 'done' then r.grade end)
  from app.self_test_open(p_token) r join app.sale_device d on d.id = r.subject_id $$;

create function app.self_test_sale(p_token text) returns uuid language sql stable security definer set search_path = app as $$
  select d.sale_id from app.self_test_open(p_token) r join app.sale_device d on d.id = r.subject_id where r.status = 'open' $$;

create function app.self_test_save(p_token text, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.checklist_run := app.self_test_open(p_token); v_sale uuid;
begin
  if r.id is null or r.status <> 'open' then raise exception 'This test link is closed. Start a new test from your sale page.' using errcode = 'P0001'; end if;
  select sale_id into v_sale from app.sale_device where id = r.subject_id;
  perform app.device_test_docs_ok(v_sale, p, 'test_shot');
  if p ? 'client' and r.client = '{}'::jsonb and length((p -> 'client')::text) <= 600 then update app.checklist_run set client = p -> 'client' where id = r.id; end if;
  perform app.checklist_result_set(r.id, p - 'retested' - 'scale_shown');
  return jsonb_build_object('ok', true);
end $$;

create function app.self_test_finish(p_token text) returns jsonb language plpgsql security definer set search_path = app as $$
declare r app.checklist_run := app.self_test_open(p_token); d app.sale_device; s app.sale; g jsonb;
begin
  if r.id is null or r.status <> 'open' then raise exception 'This test link is closed. Start a new test from your sale page.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.checklist_result where run_id = r.id) then raise exception 'Run at least one test first.' using errcode = 'P0001'; end if;
  g := app.checklist_finish(r.id);
  select * into d from app.sale_device where id = r.subject_id;
  select * into s from app.sale where id = d.sale_id;
  perform app.emit('sale.self_test', 'sale', s.id::text, jsonb_build_object('grade', g ->> 'overall', 'failed', g #> '{counts,fail}', 'skipped', g #> '{counts,skipped}'),
    'Seller self-test done for ' || s.code || ': ' || (g #>> '{counts,pass}') || ' passed, ' || (g #>> '{counts,fail}') || ' failed', '/staff/sales/' || s.id);
  perform app.notify('device_self_test_received', app.sale_email(s), app.sale_vars(s) || jsonb_build_object('passed', g #>> '{counts,pass}', 'failed', g #>> '{counts,fail}', 'skipped', g #>> '{counts,skipped}'), 'self-test:' || r.id);
  perform app.notify_staff('staff_self_test_done', array['intake'], app.sale_vars(s) || jsonb_build_object('passed', g #>> '{counts,pass}', 'failed', g #>> '{counts,fail}', 'skipped', g #>> '{counts,skipped}'),
    'Seller self-test done for ' || s.code || ': ' || (g #>> '{counts,fail}') || ' failed', '/staff/sales/' || s.id, 'normal', 'self-test:' || r.id);
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true, 'grade', g);
end $$;

-- the staff checklist for one device
create function app.intake_test_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.sale_device; s app.sale; v_ctx jsonb; v_id uuid;
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = d.sale_id;
  if s.status <> 'received' then raise exception 'Receive the device first, then test it.' using errcode = 'P0001'; end if;
  v_ctx := app.device_test_ctx(d);
  if v_ctx is null then raise exception 'The device test is for phones and tablets. Use the grade form for this device.' using errcode = 'P0001'; end if;
  if d.missing then raise exception 'This device is marked missing. Clear that first if it has turned up.' using errcode = 'P0001'; end if;
  select id into v_id from app.checklist_run where subject_kind = 'sale_device' and subject_id = d.id and stage = 'staff' and status = 'open';
  if v_id is null then
    -- a new test replaces a finished one: the answers are copied so only what changed is answered again
    insert into app.checklist_run (template_id, template_version, subject_kind, subject_id, stage, ctx, by_staff)
    values ('phone', (select version from app.checklist_template where id = 'phone'), 'sale_device', d.id, 'staff', v_ctx, app.staff_now()) returning id into v_id;
    insert into app.checklist_result (run_id, item_key, outcome, choice, value, skip_reason, doc_ids, scale_shown, retested)
    select v_id, x.item_key, x.outcome, x.choice, x.value, x.skip_reason, x.doc_ids, x.scale_shown, x.retested from app.checklist_result x
    where x.run_id = (select (app.device_test_run(d.id, 'staff', array['done'])).id);
    update app.checklist_run set status = 'replaced' where subject_kind = 'sale_device' and subject_id = d.id and stage = 'staff' and status = 'done';
  end if;
  return jsonb_build_object('ok', true, 'run_id', v_id);
end $$;

create function app.intake_test_get(p jsonb) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('device', jsonb_build_object('id', d.id, 'n', d.n, 'model_name', d.model_name, 'storage', d.storage, 'quoted', g.label, 'unit_cents', d.unit_cents, 'final_unit_cents', d.final_unit_cents, 'carrier_locked', d.carrier_locked,
      'graded_at', d.graded_at, 'accessory_cut_cents', d.accessory_cut_cents),
    'sale', jsonb_build_object('id', s.id, 'code', s.code, 'status', s.status, 'box', coalesce((s.choices ->> 'box')::boolean, false), 'charger', coalesce((s.choices ->> 'charger')::boolean, false)),
    'needed', app.device_test_needed(d, s), 'os', app.device_test_ctx(d) ->> 'os',
    'run', case when r.id is not null then jsonb_build_object('id', r.id, 'status', r.status, 'started_at', r.started_at, 'finished_at', r.finished_at) end,
    'items', case when r.id is not null then app.checklist_items(r.template_id, 'staff', r.ctx) else '[]'::jsonb end,
    'results', coalesce((select jsonb_object_agg(x.item_key, jsonb_build_object('outcome', x.outcome, 'choice', x.choice, 'value', x.value, 'skip_reason', x.skip_reason, 'doc_ids', to_jsonb(x.doc_ids), 'scale_shown', x.scale_shown, 'retested', x.retested))
      from app.checklist_result x where x.run_id = r.id), '{}'::jsonb),
    'self', case when o.id is not null then jsonb_build_object('status', o.status, 'finished_at', o.finished_at, 'grade', coalesce(o.grade, app.checklist_grade(o.id)),
      'results', (select coalesce(jsonb_object_agg(x.item_key, jsonb_build_object('outcome', x.outcome, 'value', x.value - 'lenses', 'doc_ids', to_jsonb(x.doc_ids))), '{}'::jsonb) from app.checklist_result x where x.run_id = o.id)) end,
    'missing', case when r.id is not null and r.status = 'open' then app.checklist_missing(r.id, o.id) else '[]'::jsonb end,
    'grade', case when r.id is not null then coalesce(r.grade, app.checklist_grade(r.id, o.id)) end)
  from app.sale_device d join app.sale s on s.id = d.sale_id join app.condition_grade g on g.id = d.quoted_condition
    left join lateral (select (app.device_test_run(d.id, 'staff', array['open', 'done'])).*) r on true
    left join lateral (select (app.device_test_run(d.id, 'self', array['open', 'done'])).*) o on true
  where d.id = (p ->> 'device_id')::uuid $$;

create function app.intake_test_save(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.sale_device; r app.checklist_run; v_imei text;
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  r := app.device_test_run(d.id, 'staff', array['open']);
  if r.id is null then raise exception 'Start the device test first.' using errcode = 'P0001'; end if;
  perform app.device_test_docs_ok(d.sale_id, p, 'intake_photo');
  if (p ->> 'item') in ('id_imei', 'id_imei2') and p ->> 'outcome' = 'pass' then
    v_imei := regexp_replace(coalesce(p #>> '{value,text}', ''), '[^0-9]', '', 'g');
    if not app.imei_valid(v_imei) then raise exception 'That IMEI is not valid. It has 15 digits; dial *#06# on the device to read it.' using errcode = 'P0001'; end if;
    p := jsonb_set(p, '{value}', jsonb_build_object('text', v_imei));
  end if;
  if p ->> 'item' = 'id_serial' and p ->> 'outcome' = 'pass' then
    if upper(regexp_replace(coalesce(p #>> '{value,text}', ''), '[^A-Za-z0-9]', '', 'g')) !~ '^[A-Z0-9]{6,20}$' then raise exception 'That serial number does not look right.' using errcode = 'P0001'; end if;
    p := jsonb_set(p, '{value}', jsonb_build_object('text', upper(regexp_replace(p #>> '{value,text}', '[^A-Za-z0-9]', '', 'g'))));
  end if;
  perform app.checklist_result_set(r.id, p);
  update app.checklist_run set by_staff = app.staff_now() where id = r.id and by_staff is distinct from app.staff_now();
  return jsonb_build_object('ok', true, 'missing', jsonb_array_length(app.checklist_missing(r.id, (app.device_test_run(d.id, 'self', array['open', 'done'])).id)));
end $$;

-- finishing the checklist grades and prices the device: the one pricing rule (app.intake_grade) is given the grade found
create function app.intake_test_finish(p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare d app.sale_device; s app.sale; r app.checklist_run; o app.checklist_run; g jsonb; v_overall text; v_lock text; v_block boolean; v_note text; v_final integer; v_cut integer := 0; v_out jsonb; v_black text; v_reprice boolean;
  v_imei text; v_serial text; v_wiped boolean; v_carrier boolean;
begin
  select * into d from app.sale_device where id = (p ->> 'device_id')::uuid for update;
  if d.id is null then raise exception 'That device was not found.' using errcode = 'P0001'; end if;
  select * into s from app.sale where id = d.sale_id for update;
  if s.status <> 'received' then raise exception 'This sale is not waiting for inspection.' using errcode = 'P0001'; end if;
  r := app.device_test_run(d.id, 'staff', array['open']);
  if r.id is null then raise exception 'Start the device test first.' using errcode = 'P0001'; end if;
  o := app.device_test_run(d.id, 'self', array['open', 'done']);
  g := app.checklist_finish(r.id, o.id);
  v_overall := coalesce(g ->> 'overall', 'A');
  select max(x.value ->> 'text') filter (where i.effect = 'imei'), max(x.value ->> 'text') filter (where i.effect = 'serial'), coalesce(bool_or(x.outcome = 'pass') filter (where i.effect = 'wiped'), false),
    coalesce(bool_or(x.outcome = 'fail') filter (where i.effect = 'carrier_lock'), false), coalesce(bool_or(x.outcome = 'fail') filter (where i.effect = 'reprice'), false),
    coalesce(bool_or(x.outcome = 'fail') filter (where i.blocking and coalesce(i.effect, '') not like 'lock:%' and coalesce(i.effect, '') not in ('carrier_lock', 'reprice', 'blacklist')), false),
    max(case x.choice when 'flagged' then 'flagged' when 'clear' then 'clear' end) filter (where i.effect = 'blacklist'),
    coalesce(max(case i.effect when 'lock:activation_lock' then 'activation_lock' when 'lock:managed' then 'managed' when 'lock:passcode' then 'passcode' end) filter (where x.outcome = 'fail' and i.effect like 'lock:%'), 'none'),
    coalesce(sum(case i.effect when 'accessory:box' then case when coalesce((s.choices ->> 'box')::boolean, false) then app.setting_num('bonus_box_cents', 0)::integer else 0 end
      when 'accessory:charger' then case when coalesce((s.choices ->> 'charger')::boolean, false) then app.setting_num('bonus_charger_cents', 0)::integer else 0 end else 0 end) filter (where x.outcome = 'fail' and i.effect like 'accessory:%'), 0)
    into v_imei, v_serial, v_wiped, v_carrier, v_reprice, v_block, v_black, v_lock, v_cut
  from app.checklist_result x join app.checklist_item i on i.template_id = r.template_id and i.key = x.item_key where x.run_id = r.id;
  v_note := left(coalesce((select string_agg((e ->> 'label') || ': ' || (e ->> 'found'), '; ') from jsonb_array_elements((g -> 'blocked') || (g -> 'drivers')) e), 'Every check passed.'), 500);
  perform set_config('app.via_device_test', '1', true);
  v_out := app.intake_grade(jsonb_build_object('device_id', d.id, 'condition', case v_overall when 'A' then 'like-new' when 'B' then 'good' when 'C' then 'fair' else 'broken' end, 'imei', v_imei, 'serial', v_serial,
    'lock_state', v_lock, 'wiped', v_wiped, 'note', v_note, 'checklist', jsonb_build_object('device_test', r.id, 'grade', v_overall, 'zones', g -> 'zones')));
  perform set_config('app.via_device_test', '', true);
  select final_unit_cents into v_final from app.sale_device where id = d.id;
  if v_final > 0 and v_overall = 'P' then v_final := round(v_final * least(greatest(app.setting_num('device_test_parts_pct', 50), 0), 100) / 100.0); end if;
  if v_final > 0 and v_carrier and not d.carrier_locked then v_final := round(v_final * least(greatest(app.setting_num('carrier_locked_multiplier', 0.9), 0), 1)); end if;
  if v_block or v_black = 'flagged' then v_final := 0; end if;
  if v_reprice and v_final is distinct from 0 then v_final := null; end if;
  update app.sale_device set final_unit_cents = v_final, accessory_cut_cents = case when v_final > 0 then v_cut else 0 end,
    imei_check = case when v_black = 'flagged' then 'flagged' when v_black = 'clear' and imei_check = 'pending' then 'clear' else imei_check end,
    imei_check_note = case when v_black is not null and (v_black = 'flagged' or imei_check = 'pending') then 'Recorded in the device test' else imei_check_note end,
    imei_checked_by = case when v_black is not null and (v_black = 'flagged' or imei_check = 'pending') then app.staff_now() else imei_checked_by end,
    imei_checked_at = case when v_black is not null and (v_black = 'flagged' or imei_check = 'pending') then now() else imei_checked_at end,
    check_source = case when v_black is not null and (v_black = 'flagged' or imei_check = 'pending') then 'staff' else check_source end where id = d.id;
  if v_black = 'flagged' then perform app.notify_staff('staff_risk_hold', array['finance'], app.sale_vars(s), 'A device was flagged on its IMEI check', '/staff/sales/' || s.id, 'urgent', 'imei-flag:' || d.id); end if;
  if jsonb_array_length(g -> 'differences') > 0 then
    insert into app.audit_log (actor, action, subject, detail) values (app.staff_now()::text, 'device_test_differs', s.code, jsonb_build_object('device', d.n, 'differences', g -> 'differences'));
    perform app.notify_staff('staff_device_test_differs', array['sales'], app.sale_vars(s) || jsonb_build_object('differences',
      (select string_agg((e ->> 'label') || ': the seller''s test ' || case e ->> 'other' when 'pass' then 'passed' else 'failed' end || ', ours ' || case e ->> 'here' when 'pass' then 'passed' else 'failed' end, '. ') || '.' from jsonb_array_elements(g -> 'differences') e)),
      'Device test differs from the seller''s own test: ' || s.code, '/staff/sales/' || s.id, 'normal', 'test-differs:' || r.id);
  end if;
  perform app.live_bump(array['sales', 'intake']);
  return jsonb_build_object('ok', true, 'grade', v_overall, 'final_unit_cents', v_final, 'needs_price', v_final is null, 'blocked', g -> 'blocked', 'differences', g -> 'differences', 'duplicate_of', v_out -> 'duplicate_of');
end $$;

-- the checks and photos behind a device's price change (for the evidence list, the dispute pack and the seller)
create function app.device_test_cites(p_device uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select jsonb_build_object('run_id', r.id, 'finished_at', r.finished_at, 'grade', r.grade ->> 'overall', 'zones', r.grade -> 'zones', 'checks', (r.grade -> 'blocked') || (r.grade -> 'drivers'),
    'differences', r.grade -> 'differences', 'skipped', r.grade -> 'skipped')
  from (select (app.device_test_run(p_device, 'staff', array['done'])).*) r where r.id is not null $$;

-- the grade form is closed for a device that is graded through the device test
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure,
  $$if not exists (select 1 from app.condition_grade where id = v_cond) then$$,
  $$if app.device_test_needed(d, s) and coalesce(current_setting('app.via_device_test', true), '') <> '1' then raise exception 'Grade this device through the device test: open "Test this device" on the sale.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.condition_grade where id = v_cond) then$$);
-- a changed grade form answer clears an accessory cut the device test made
select pg_temp.patch_fn('app.intake_grade(jsonb)'::regprocedure,
  $$checklist = coalesce(p -> 'checklist', '{}'::jsonb), final_unit_cents = v_final,$$,
  $$checklist = coalesce(p -> 'checklist', '{}'::jsonb), final_unit_cents = v_final, accessory_cut_cents = 0,$$);

select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure,
  $$if exists (select 1 from app.sale_device where sale_id = s.id and final_unit_cents is null) and v_over is null then$$,
  $$if exists (select 1 from app.sale_device d where d.sale_id = s.id and app.device_test_needed(d, s) and (app.device_test_run(d.id, 'staff', array['done'])).id is null) then
    raise exception 'Finish the device test for each device first.' using errcode = 'P0001';
  end if;
  if exists (select 1 from app.sale_device where sale_id = s.id and final_unit_cents is null) and v_over is null then$$);
select pg_temp.patch_fn('app.intake_finish(jsonb)'::regprocedure,
  $$case when v_total = 0 then 0 else v_total + s.bonus_cents end$$,
  $$case when v_total = 0 then 0 else greatest(v_total + s.bonus_cents - (select coalesce(sum(accessory_cut_cents), 0)::integer from app.sale_device where sale_id = s.id and final_unit_cents > 0), 0) end$$);

-- ------------------------------------------------------------------ the seller sees every result and signs for the price changes
create table app.deduction_acceptance (
  sale_id        uuid primary key references app.sale (id) on delete cascade,
  body           text not null,
  sha256         text not null,
  signer_name    text not null check (length(signer_name) between 3 and 120),
  declarations   jsonb not null,
  signer_ip_key  text,
  signer_ua      text,
  final_cents    integer not null check (final_cents >= 0),
  signed_at      timestamptz not null default now()
);
alter table app.deduction_acceptance enable row level security;
revoke all on app.deduction_acceptance from public, anon, authenticated;
create trigger deduction_acceptance_no_update before update on app.deduction_acceptance for each row execute function app.agreement_no_change();

select pg_temp.patch_fn('app.deduction_evidence(uuid)'::regprocedure,
  $$'imei_check', imei_check, 'lock_state', lock_state, 'missing', to_jsonb(needs)) order by n) from m), '[]'::jsonb))$$,
  $$'imei_check', imei_check, 'lock_state', lock_state, 'missing', to_jsonb(needs), 'tests', app.device_test_cites(id), 'accessory_cut_cents', accessory_cut_cents) order by n) from m), '[]'::jsonb),
    'acceptance', (select jsonb_build_object('signed_at', a.signed_at, 'signer_name', a.signer_name, 'sha256', a.sha256, 'body', a.body) from app.deduction_acceptance a where a.sale_id = p_sale))$$);

create function app.sale_tests(p_sale uuid) returns jsonb language sql stable security definer set search_path = app as $$
  select coalesce(jsonb_agg(jsonb_build_object('n', d.n, 'model_name', d.model_name, 'can_start', s.status in ('offered', 'accepted', 'label_sent', 'dropoff_booked'),
    'self', case when o.id is not null then jsonb_build_object('status', o.status, 'token', case when o.status = 'open' then o.token end, 'finished_at', o.finished_at, 'grade', coalesce(o.grade, app.checklist_grade(o.id)), 'results', app.checklist_results_view(o.id)) end,
    'staff', case when r.id is not null and s.inspected_at is not null then jsonb_build_object('finished_at', r.finished_at, 'grade', r.grade, 'results', app.checklist_results_view(r.id)) end,
    'accessory_cut_cents', case when s.inspected_at is not null then d.accessory_cut_cents else 0 end) order by d.n), '[]'::jsonb)
  from app.sale s join app.sale_device d on d.sale_id = s.id
    left join lateral (select (app.device_test_run(d.id, 'staff', array['done'])).*) r on true
    -- the seller sees the test in progress (its QR code) first, else the last finished one
    left join lateral (select (coalesce(app.device_test_run(d.id, 'self', array['open']), app.device_test_run(d.id, 'self', array['done']))).*) o on true
  where s.id = p_sale and s.kind <> 'bulk' and app.device_test_ctx(d) is not null $$;

-- the words the seller signs: each device, each check that changed its price, and the final amount
create function app.price_change_text(s app.sale, p_name text) returns text language sql stable security definer set search_path = app as $$
  select concat_ws(E'\n',
    'Acceptance of the final offer, sale ' || s.code || '.',
    'First offer: ' || app.money(s.offer_cents) || '. Final offer: ' || app.money(s.final_cents) || '.',
    'What we found: ' || rtrim(coalesce(s.final_offer_reason, 'see below'), '. ') || '.',
    (select string_agg(concat_ws(E'\n',
        'Device ' || d.n || ': ' || d.model_name || coalesce(' ' || d.storage, '') || '. ' || case when d.missing then 'Not in the shipment.' else 'Described as ' || q.label || ', graded ' || coalesce(g.label, q.label) || '.' end
          || ' Offered ' || app.money(d.unit_cents) || ', final ' || coalesce(app.money(d.final_unit_cents), 'set by hand') || '.',
        (select string_agg('  - ' || (e ->> 'label') || ': ' || (e ->> 'found') || case when jsonb_array_length(e -> 'doc_ids') > 0 then ' (' || jsonb_array_length(e -> 'doc_ids') || ' photo' || case when jsonb_array_length(e -> 'doc_ids') > 1 then 's' else '' end || ' on file)' else '' end, E'\n')
          from jsonb_array_elements(coalesce(app.device_test_cites(d.id) -> 'checks', '[]'::jsonb)) e),
        case when d.accessory_cut_cents > 0 and d.final_unit_cents > 0 then '  - Accessories promised and not in the box: ' || app.money(d.accessory_cut_cents) || ' less.' end,
        case when d.grade_note is not null and app.device_test_cites(d.id) is null then '  - ' || d.grade_note end), E'\n' order by d.n)
      from app.sale_device d join app.condition_grade q on q.id = d.quoted_condition left join app.condition_grade g on g.id = d.graded_condition
      where d.sale_id = s.id and (d.missing or d.final_unit_cents is distinct from d.unit_cents or d.accessory_cut_cents > 0)),
    'I have seen each result and photo listed above. I accept the final offer of ' || app.money(s.final_cents) || ' for this sale and agree to be paid that amount.',
    'Signed electronically by ' || p_name || '.') $$;

select pg_temp.patch_fn('app.sale_view(app.sale)'::regprocedure,
  $$'signer_title', (select a.signer_title from app.agreement a where a.sale_id = s.id),$$,
  $$'signer_title', (select a.signer_title from app.agreement a where a.sale_id = s.id), 'tests', app.sale_tests(s.id),
    'price_change_text', case when s.status = 'final_offer_sent' then app.price_change_text(s, '[your name]') end,
    'price_change_signed', (select jsonb_build_object('at', a.signed_at, 'name', a.signer_name, 'sha256', a.sha256) from app.deduction_acceptance a where a.sale_id = s.id),$$);

create function app.final_offer_sign(p_sale uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app as $$
declare s app.sale; v_name text := nullif(trim(p ->> 'name'), ''); v_body text; v_out jsonb; v_vars jsonb;
begin
  select * into s from app.sale where id = p_sale for update;
  if s.id is null or s.status <> 'final_offer_sent' then raise exception 'This final offer has already been answered.' using errcode = 'P0001'; end if;
  if v_name is null or length(v_name) < 3 or position(' ' in v_name) = 0 then raise exception 'Type your full legal name to sign for the final offer.' using errcode = 'P0001'; end if;
  if not coalesce((p #>> '{declares,seen}')::boolean, false) then raise exception 'Tick the box to say you have seen the results and accept the price changes.' using errcode = 'P0001'; end if;
  v_body := app.price_change_text(s, left(v_name, 120));
  insert into app.deduction_acceptance (sale_id, body, sha256, signer_name, declarations, signer_ip_key, signer_ua, final_cents)
  values (s.id, v_body, encode(sha256(convert_to(v_body, 'UTF8')), 'hex'), left(v_name, 120), jsonb_build_object('seen', true), left(p ->> 'ip_key', 64), left(p ->> 'ua', 200), s.final_cents);
  v_out := app.final_offer_decide(s.id, true);
  v_vars := app.sale_vars(s) || jsonb_build_object('signer_name', left(v_name, 120), 'signed_at', to_char(now() at time zone 'America/Toronto', 'FMMonth FMDD, YYYY at FMHH12:MI am'), 'record', left(encode(sha256(convert_to(v_body, 'UTF8')), 'hex'), 12));
  perform app.notify('final_offer_signed', app.sale_email(s), v_vars, 'final-signed:' || s.id);
  perform app.notify_staff('staff_final_offer_signed', array['finance'], v_vars, 'Final offer signed: ' || s.code || ', ' || app.money(s.final_cents), '/staff/sales/' || s.id, 'normal', 'final-signed:' || s.id);
  return v_out;
end $$;

select pg_temp.patch_fn('app.seller_act(text, uuid, uuid, text, jsonb)'::regprocedure,
  $$when 'final_accept' then return app.final_offer_decide(v, true);$$,
  $$when 'final_accept' then return app.final_offer_sign(v, p);
    when 'test_start' then return app.self_test_start(v, p);$$);

-- no payout on a lowered price until the seller has signed for it
select pg_temp.patch_fn('app.payout_blockers(uuid)'::regprocedure,
  $$case when s.status not in ('inspected', 'final_offer_accepted', 'paid_out') then 'The final price is not settled' end,$$,
  $$case when s.status not in ('inspected', 'final_offer_accepted', 'paid_out') then 'The final price is not settled' end,
    case when s.status = 'final_offer_accepted' and not exists (select 1 from app.deduction_acceptance a where a.sale_id = s.id and a.final_cents = s.final_cents) then 'The seller has not signed for the price changes' end,$$);

-- a self-test screenshot is the seller's own file
select pg_temp.patch_fn('app.document_add(jsonb)'::regprocedure,
  $$if v_staff is null and v_kind not in ('id_front', 'id_back', 'device_photo') then$$,
  $$if v_staff is null and v_kind not in ('id_front', 'id_back', 'device_photo', 'test_shot') then$$);

-- the sale page tells Intake which devices go through the device test
select pg_temp.patch_fn('app.sale_get(jsonb)'::regprocedure,
  $$'carrier_locked', d.carrier_locked, 'missing', d.missing,$$,
  $$'carrier_locked', d.carrier_locked, 'missing', d.missing, 'test_needed', app.device_test_needed(d, s), 'test_done', (app.device_test_run(d.id, 'staff', array['done'])).id is not null, 'accessory_cut_cents', d.accessory_cut_cents,
        'self_test', (select jsonb_build_object('status', o.status, 'pass', coalesce(o.grade, app.checklist_grade(o.id)) #> '{counts,pass}', 'fail', coalesce(o.grade, app.checklist_grade(o.id)) #> '{counts,fail}', 'skipped', coalesce(o.grade, app.checklist_grade(o.id)) #> '{counts,skipped}')
          from (select (app.device_test_run(d.id, 'self', array['open', 'done'])).*) o where o.id is not null),$$);

insert into app.notification_type (code, audience, category, label, urgent, notice_title, notice_body, notice_link) values
  ('device_self_test_received', 'seller', 'transactional', 'Phone test results received', false, 'Your phone test is in', '{passed} passed, {failed} failed, {skipped} skipped. We run the same tests when your {device_name} arrives.', '/account/sales/{sale_id}'),
  ('final_offer_signed', 'seller', 'transactional', 'Final offer accepted and signed', false, 'You accepted the final offer', 'Your signature for {final_price} is on file. Your payout is next.', '/account/sales/{sale_id}'),
  ('staff_self_test_done', 'staff', 'staff', 'A seller finished the self-test', false, null, null, null),
  ('staff_device_test_differs', 'staff', 'staff', 'The device test differs from the seller''s own test', false, null, null, null),
  ('staff_final_offer_signed', 'staff', 'staff', 'A seller signed for the final offer', false, null, null, null);

insert into app.door_route (route, fn, roles, refusal) values
  ('staff_read:intake_test_get', 'app.intake_test_get', array['intake'], 'This is for Intake and administrators.'),
  ('staff_do:intake_test_start', 'app.intake_test_start', array['intake'], 'This is for Intake and administrators.'),
  ('staff_do:intake_test_save', 'app.intake_test_save', array['intake'], 'This is for Intake and administrators.'),
  ('staff_do:intake_test_finish', 'app.intake_test_finish', array['intake'], 'This is for Intake and administrators.');

revoke all on function app.checklist_applies(jsonb, jsonb), app.checklist_rank(text), app.checklist_result_grade(app.checklist_item, app.checklist_result), app.checklist_items(text, text, jsonb),
  app.checklist_result_set(uuid, jsonb), app.checklist_missing(uuid, uuid), app.checklist_grade(uuid, uuid), app.checklist_finish(uuid, uuid), app.checklist_results_view(uuid),
  app.device_test_ctx(app.sale_device), app.device_test_needed(app.sale_device, app.sale), app.device_test_run(uuid, text, text[]), app.device_test_docs_ok(uuid, jsonb, text),
  app.self_test_start(uuid, jsonb), app.self_test_open(text), app.self_test_get(text), app.self_test_sale(text), app.self_test_save(text, jsonb), app.self_test_finish(text),
  app.intake_test_start(jsonb), app.intake_test_get(jsonb), app.intake_test_save(jsonb), app.intake_test_finish(jsonb), app.device_test_cites(uuid), app.sale_tests(uuid),
  app.price_change_text(app.sale, text), app.final_offer_sign(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function app.self_test_get(text), app.self_test_sale(text), app.self_test_save(text, jsonb), app.self_test_finish(text) to service_role;

update app.schema_marker set version = 56, applied_at = now();

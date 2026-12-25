-- 0124 (REQ-050, REQ-112): a live chat, before the agents are switched on. Kit 0.73.3, 0.73.6 and 0.74.1.
--   1. A visitor who asks for a person after an automatic answer waits again in the reply watch, also when they ask a second time.
--   2. An agent takes a chat nobody has after 2 minutes, and one a colleague has after 10 (app.agent_setting). A colleague has it when
--      they answered in it, or opened it after the visitor wrote. The list of work is made once a minute.
--   3. An agent does not write in a chat that somebody answered since, or that a colleague still has time for: staff take over at any time.
--   4. An answer refused for giving something away says to leave that sentence out and answer the rest.
-- Test: db/tests/99_role_agents.sql, db/tests/99_zz_chat_wait.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- 1
select pg_temp.patch_fn('app.reply_watch_row()'::regprocedure, $o$  if v_ref is null or v_who is null then return new; end if;
$o$, $n$  if v_ref is null or v_who is null then return new; end if;
  -- the handover line: the visitor asks for a person now, also after an automatic answer had closed the conversation
  if coalesce((r -> 'meta' ->> 'handoff')::boolean, false) or coalesce(tg_argv[9], '') <> '' and r ->> tg_argv[9] = 'handoff' then
    perform app.reply_in(jsonb_build_object('channel', tg_argv[0], 'ref', v_ref, 'at', v_at));
    return new;
  end if;
$n$);
-- the handover line is written once in a chat; a second ask waits too
select pg_temp.patch_fn('app.chat_handoff(text, text)'::regprocedure, $o$ || '.' end, 'handoff');
  end if;$o$, $n$ || '.' end, 'handoff');
  else
    perform app.reply_in(jsonb_build_object('channel', 'chat', 'ref', c.id, 'at', now()));
  end if;$n$);

-- 2
alter table app.agent_setting
  add column chat_wait_minutes integer not null default 2 check (chat_wait_minutes between 0 and 60),
  add column taken_chat_wait_minutes integer not null default 10 check (taken_chat_wait_minutes between 0 and 120);
create function app._agent_chat_wait(p_taken boolean) returns interval
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select make_interval(mins => case when p_taken then taken_chat_wait_minutes else chat_wait_minutes end) from app.agent_setting $$;
revoke all on function app._agent_chat_wait(boolean) from public, anon, authenticated;
select pg_temp.patch_fn('app._agent_sweep(timestamptz)'::regprocedure, $o$interval '5 minutes'$o$, $n$interval '50 seconds'$n$);

alter table app.chat add column seen_at timestamptz; -- when a person of the team last opened it
select pg_temp.patch_fn('app.chat_get(jsonb)'::regprocedure, $o$  select app.alert_seen_all(p ->> 'id')$o$,
  $n$  update app.chat set seen_at = now() where id = (p ->> 'id')::uuid and status <> 'closed' and exists (select 1 from app.staff s where s.id = app.staff_now() and s.email not like '%agents.invalid');
  select app.alert_seen_all(p ->> 'id')$n$);

select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$coalesce(m.at, c.waiting_since) as since, m.body
$o$, $n$coalesce(m.at, c.waiting_since) as since, m.body,
           app._agent_chat_wait(c.owner_id is not null or coalesce(c.seen_at > coalesce(m.at, c.waiting_since), false)) as wait
$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$ as detail, 1 as priority, since from chat$o$, $n$ as detail, 1 as priority, since from chat where since < now() - wait$n$);
select pg_temp.patch_fn('app._agent_inbox()'::regprocedure, $o$where since < now() - interval '10 minutes'$o$, $n$where (kind = 'chat' or since < now() - interval '10 minutes')$n$);

-- 3
select pg_temp.patch_fn('app._agent_guard(uuid, text, jsonb)'::regprocedure, $o$  when 'chat_reply' then perform app._agent_amount_check(e, 'chat', v_id, p ->> 'body');$o$,
  $n$  when 'chat_reply' then
    perform app._agent_amount_check(e, 'chat', v_id, p ->> 'body');
    perform 1 from app.chat c where c.id::text = v_id for update;
    if e.source = 'inbox' and not exists (select 1 from app._agent_inbox() i where i.kind = 'chat' and i.ref like v_id || '@%') then
      raise exception 'This chat has its answer, or a colleague is on it. Write nothing more and finish.' using errcode = 'P0001';
    end if;$n$);

-- 4
select pg_temp.patch_fn('app._agent_figure_error(uuid, text)'::regprocedure, $o$no half price, no discount. Hand back.'$o$,
  $n$no half price, no discount, and never the words costs nothing. Leave that sentence out and answer the rest. Hand back when it is all they ask.'$n$);

update app.schema_marker set version = 124, applied_at = now();

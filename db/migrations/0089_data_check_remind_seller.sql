-- 0089: Data check reminders, review fixes (REQ-029). The 20 hour limit of app.data_check_remind (0088) was kept per record
-- kind, so one seller could get a reminder for a sale and another for their account on the same day: the limit is now on
-- the seller, whichever path staff use. The data check actions were open to every staff role, so Intake could email a
-- seller: answering a check and emailing the seller are now for Sales, Finance and Admin (the roles that deal with
-- sellers). Every role still reads the list and the checks on the sale page.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

select pg_temp.patch_fn('app.data_check_remind(jsonb)'::regprocedure, $o$  v := app.data_check_reminder_ok(v_subject, v_id, app.staff_now());$o$,
  $n$  if exists (select 1 from app.data_check_reminder r where r.sent_at > now() - interval '20 hours'
      and ((r.subject = 'seller' and r.subject_id = x.id) or (r.subject = 'sale' and r.subject_id in (select s.id from app.sale s where s.seller_id = x.id)))) then
    raise exception 'A reminder went out to this seller in the last day. Try again tomorrow.' using errcode = 'P0001';
  end if;
  v := app.data_check_reminder_ok(v_subject, v_id, app.staff_now());$n$);

update app.door_route set roles = array['sales', 'finance'], refusal = 'Answering data checks and emailing the seller are for Sales, Finance and Admin.'
 where route in ('staff_do:data_check_answer', 'staff_do:data_check_remind');

update app.schema_marker set version = 89, applied_at = now();

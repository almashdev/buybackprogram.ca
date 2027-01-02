#!/usr/bin/env bash
# 0184: the payout run never pays twice. Real sessions side by side on the test database (scripts/test-db.sh calls this last).
# The first session keeps its transaction open for a second, so the second one has to wait for it, then finds the work done.
#   db/tests/payout_run_two_at_once.sh postgresql://.../buyback_test
set -euo pipefail
URL="$1"; export PGOPTIONS='-c client_min_messages=error'
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT
q() { command psql -X -q -At -v ON_ERROR_STOP=1 "$URL" "$@"; }
q > /dev/null <<'SQL'
select test.suite('payout run, two at once');
select test.mk_staff('two_fin', 'finance'), test.mk_staff('two_fin2', 'finance'), test.mk_staff('two_adm', 'admin'), test.mk_staff('two_adm2', 'admin'), test.mk_staff('two_ada', 'sales');
update app.payout_switch set on_ = false where one;
update app.payout_run set status = 'done', done_at = now() where status <> 'done';
insert into app.seller (id, email, name, id_verified_until, payout_method, payout_detail) select test.id('two:x:' || t), t || '@two.example.test', 'Robin ' || t, now() + interval '1 year', 'etransfer', t || '@two.example.test' from unnest(array['one', 'hand', 'earn', 'void']) t;
begin;
set local session_replication_role = replica;
insert into app.sale (id, code, title, offer_cents, final_cents, status, seller_id, contact, token) select test.id('two:s:' || t), 'BB-TW' || upper(rpad(t, 4, 'X')), 'iPhone 15', 20000, 20000, case when t in ('earn', 'void') then 'paid_out' else 'inspected' end, test.id('two:x:' || t), jsonb_build_object('email', t || '@two.example.test'), md5(t) || md5(t || 'two') from unnest(array['one', 'hand', 'earn', 'void']) t;
insert into app.agreement (sale_id, template_version, body, sha256, signer_name, declarations) select test.id('two:s:' || t), 1, 'x', 'x', 'Robin', '{}' from unnest(array['one', 'hand', 'earn', 'void']) t;
commit;
insert into app.payout (id, sale_id, seller_id, amount_cents, method, status, sent_at, reference) select test.id('two:y:' || t), test.id('two:s:' || t), test.id('two:x:' || t), 20000, 'etransfer', case when t in ('earn', 'void') then 'sent' else 'due' end, case when t in ('earn', 'void') then now() end, case when t in ('earn', 'void') then 'TWO0' end from unnest(array['one', 'hand', 'earn', 'void']) t;
insert into app.partner (id, name, slug, contact_email) values (test.id('two:p'), 'Example Two', 'two-partner', 'two@partner.example.test');
insert into app.partner_earning (partner_id, sale_id, cents, earned_at) values (test.id('two:p'), test.id('two:s:earn'), 5000, now() - interval '40 days');
insert into app.partner_statement (id, partner_id, month) values (test.id('two:st'), test.id('two:p'), (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date);
insert into app.commission_month (month) values ('2001-01-01') on conflict do nothing;
insert into app.commission_due (month, staff_id, devices, per_device_cents, cents) values ('2001-01-01', test.id('staff:two_ada'), 10, 200, 2000);
select app.door(test.id('staff:two_fin'), 'aal2', 'staff_do', 'partner_statement_check', jsonb_build_object('id', test.id('two:st')));
select app.door(test.id('staff:two_adm'), 'aal2', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', test.id('two:st')));
SQL
# side_by_side <name> <sql A> <sql B>: A runs and waits a second before it commits, B starts while A is open.
side_by_side() {
  q -c "begin" -c "$2" -c "select pg_sleep(1)" -c "commit" > "$OUT/$1.a" 2>&1 & local a=$!
  sleep 0.4
  q -c "$3" > "$OUT/$1.b" 2>&1 & local b=$!
  A=ok; B=ok; wait $a || A=refused; wait $b || B=refused
}
ok() { q -v n="$1" -v r="$2" > /dev/null <<< "select test.suite('payout run, two at once'); select test.ok(:'n', :'r' = 't');"; }
is() { q -v n="$1" -v g="$2" -v w="$3" > /dev/null <<< "select test.suite('payout run, two at once'); select test.eq(:'n', :'g'::text, :'w'::text);"; }
by() { echo "select app.door(test.id('staff:two_$1'), 'aal2', 'staff_do', '$2', $3)"; }
row() { echo "jsonb_build_object('id', (select id from app.payout_run_row r where run_id = '$RUN' and coalesce(payout_id, statement_id, staff_id) = test.id('$1')), 'reference', '$2')"; }

# a void while the next statement is checked: the earning is on one of them, never carried and open at once
q > /dev/null <<'SQL'
insert into app.partner (id, name, slug, contact_email) values (test.id('two:pv'), 'Example Void', 'two-void', 'void@partner.example.test');
begin;
set local session_replication_role = replica;
insert into app.partner_earning (partner_id, sale_id, cents, earned_at) values (test.id('two:pv'), test.id('two:s:void'), 1000, now() - interval '40 days');
commit;
insert into app.partner_statement (id, partner_id, month) values (test.id('two:v1'), test.id('two:pv'), (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date);
select app.door(test.id('staff:two_fin'), 'aal2', 'staff_do', 'partner_statement_check', jsonb_build_object('id', test.id('two:v1')));
select app.door(test.id('staff:two_adm'), 'aal2', 'admin_do', 'partner_statement_approve', jsonb_build_object('id', test.id('two:v1')));
insert into app.partner_statement (id, partner_id, month) values (test.id('two:v2'), test.id('two:pv'), date_trunc('month', now() at time zone 'America/Toronto')::date);
SQL
side_by_side void "select app.door(test.id('staff:two_adm'), 'aal2', 'admin_do', 'partner_statement_void', jsonb_build_object('id', test.id('two:v1'), 'reason', 'The wrong month'))" "$(by fin partner_statement_check "jsonb_build_object('id', test.id('two:v2'))")"
is 'a void and the next check at once: what was void is not carried' "$A $(grep -ci deadlock "$OUT/void.b" || true) $(q -c "select count(*) from app.partner_statement_line where from_id = test.id('two:v1') and live")" 'ok 0 0'

side_by_side start "$(by fin payout_run_start "'{}'")" "$(by fin2 payout_run_start "'{}'")"
is 'two people start a run at once: both see the same one' "$A $B $(q -c "select count(*) from app.payout_run where status <> 'done'")" 'ok ok 1'
side_by_side tick "select app.payout_run_tick()" "select app.payout_run_tick()"
RUN=$(q -c "select id from app.payout_run where status <> 'done'")
is 'the tick makes no second one' "$(q -c "select count(*) from app.payout_run where status <> 'done'")" 1
is 'each payment is in it once' "$(q -c "select count(*) || ' ' || count(distinct coalesce(payout_id, statement_id, staff_id)) from app.payout_run_row where run_id = '$RUN' and coalesce(payout_id, statement_id, staff_id) in (test.id('two:y:one'), test.id('two:y:hand'), test.id('two:st'), test.id('staff:two_ada'))")" '4 4'

side_by_side prepare "$(by fin payout_run_prepare "jsonb_build_object('id', '$RUN')")" "$(by fin2 payout_run_prepare "jsonb_build_object('id', '$RUN')")"
is 'it is prepared once' "$A $B" 'ok refused'
side_by_side approve "$(by adm payout_run_approve "jsonb_build_object('id', '$RUN')")" "$(by adm2 payout_run_approve "jsonb_build_object('id', '$RUN')")"
is 'and approved once' "$A $B $(q -c "select count(*) from app.audit_log where action = 'payout_run_approve' and subject = '$RUN'")" 'ok refused 1'

side_by_side pay "$(by fin payout_run_pay "$(row two:y:one TWO1)")" "$(by fin2 payout_run_pay "$(row two:y:one TWO2)")"
is 'two people tick off the same seller at once: one payment' "$A $B $(grep -c 'paid already, reference TWO1' "$OUT/pay.b")" 'ok refused 1'
side_by_side hand "$(by fin payout_send "jsonb_build_object('id', test.id('two:y:hand'), 'reference', 'TWO3')")" "$(by fin2 payout_run_pay "$(row two:y:hand TWO4)")"
is 'paid on Payouts while the run pays it: one payment' "$A $B $(grep -c 'paid already, reference TWO3' "$OUT/hand.b")" 'ok refused 1'
side_by_side partner "$(by fin payout_run_pay "$(row two:st TWO5)")" "select app.door(test.id('staff:two_adm'), 'aal2', 'admin_do', 'partner_pay', jsonb_build_object('id', test.id('two:p'), 'reference', 'TWO6'))"
is 'a partner paid here and on Growth at once: one payment' "$A $B $(q -c "select string_agg(paid_ref, ',') from app.partner_earning where partner_id = test.id('two:p')")" 'ok refused TWO5'
side_by_side staff "$(by fin payout_run_pay "$(row staff:two_ada TWO7)")" "$(by fin2 payout_run_pay "$(row staff:two_ada TWO8)")"
is 'the same commission twice at once: one payment' "$A $B $(q -c "select paid_ref from app.commission_due where staff_id = test.id('staff:two_ada')")" 'ok refused TWO7'

ok 'each seller was told once' "$(q -c "select count(*) = 2 and count(distinct to_address) = 2 from app.notification_outbox where code = 'payout_sent' and to_address like '%@two.example.test'")"
q -c "select app.ledger_sweep('{\"no_statement\": true, \"limit\": 100000}')" -c "select app.ledger_sweep('{\"no_statement\": true, \"limit\": 100000}')" > /dev/null
is 'and the books hold one payment for each' "$(q -c "select (select count(*) from app.journal where source_key in ('payout_sent:' || test.id('two:y:one'), 'payout_sent:' || test.id('two:y:hand'))) || ' ' || (select count(*) from app.journal where ref = 'TWO5') || ' ' || (select coalesce(sum(debit_cents - credit_cents), 0) from app.journal_line where party_id in (test.id('two:x:one'), test.id('two:x:hand'), test.id('two:p')))")" '2 1 0'

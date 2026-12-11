-- money-out second step for the phone app (migration 0079): one use per code, every try audited, no browser grant.
select test.suite('money totp');
insert into app.staff (id, email, name, role) values (test.id('staff:mt_fin'), 'mt-fin@example.test', 'Fin Example', 'finance'), (test.id('staff:mt_off'), 'mt-off@example.test', 'Off Example', 'finance') on conflict (id) do nothing;
update app.staff set active = false where id = test.id('staff:mt_off');
select test.throws('an inactive person cannot be enrolled', format($$select app.money_totp_enroll(%L, 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP')$$, test.id('staff:mt_off')), 'not found');
select app.money_totp_enroll(test.id('staff:mt_fin'), 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
select test.eq('an enrolled person has a secret', app.money_totp_get(test.id('staff:mt_fin')) ->> 'secret', 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP');
select test.eq('a person with no secret reads null', app.money_totp_get(test.id('staff:mt_off')), null::jsonb);
select test.eq('a good code is accepted once', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 100, true), true);
select test.eq('the same step is refused (replay)', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 100, true), false);
select test.eq('an older step is refused', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 99, true), false);
select test.eq('a newer step is accepted', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 101, true), true);
select test.eq('a wrong code is refused', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 0, false), false);
select test.eq('every try is in the audit log', (select count(*) from app.audit_log where actor = test.id('staff:mt_fin')::text and action in ('money.elevate', 'money.elevate_refused')), 5::bigint);
select app.money_totp_enroll(test.id('staff:mt_fin'), 'KRSXG5CTMVRXEZLUKRSXG5CTMVRXEZLU');
select test.eq('enrolling again restarts the replay guard', app.money_totp_used(test.id('staff:mt_fin'), 'key-1', 50, true), true);
select test.eq('the table has no browser or web grant', has_table_privilege('anon', 'app.money_totp', 'select') or has_table_privilege('authenticated', 'app.money_totp', 'select') or has_table_privilege('service_role', 'app.money_totp', 'select'), false);
select test.eq('no browser role can call the functions', has_function_privilege('anon', 'app.money_totp_used(uuid, text, bigint, boolean)', 'execute') or has_function_privilege('authenticated', 'app.money_totp_get(uuid)', 'execute') or has_function_privilege('anon', 'app.money_totp_enroll(uuid, text)', 'execute'), false);
select test.eq('enrolling is not callable by the web role', has_function_privilege('service_role', 'app.money_totp_enroll(uuid, text)', 'execute'), false);

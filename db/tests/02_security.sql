-- Functions: a fixed search_path on every SECURITY DEFINER function, nothing callable by PUBLIC, anon or authenticated,
-- and the web role may call exactly the pinned list below (a new callable function must be added here on purpose).
select test.suite('security');
select test.eq('every security definer function sets its search_path', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'app' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0::bigint);
select test.eq('no app function is callable by anon, authenticated or PUBLIC', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated']) r
  where n.nspname = 'app' and has_function_privilege(r, p.oid, 'execute')), 0::bigint);
select test.eq('the web role may call exactly the pinned functions',
  (select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and has_function_privilege('service_role', p.oid, 'execute')),
  'accept_now,address_parts,agreement_copy,ai_budget_take,ai_usage_add,api_auth,api_preview_new,api_preview_use,assistant_context,catalogue,chat_bot_say,chat_handoff,chat_send,chat_view,chats_tick,client_error_log,customer_lookup,data_health_run,digests_send,document_add,document_open,documents_purge_take,documents_purged,door,email_may_send,email_suppress,game_cfg,game_claim,game_start,growth_tick,gsc_token,gsc_token_set,health_public,howto_public,idem_get,idem_put,imei_auto_result,imei_auto_take,inbound_email_take,indexnow_done,indexnow_take,industries_public,intent_set,intent_take,internal_action,internal_counts,internal_list,internal_money,internal_orders,job_report,lead_capture,leads_tick,learn_admin,learn_admin_save,learn_attempt,learn_check_scenes,learn_gate,learn_guide_public,learn_guides,learn_home,learn_is_admin,learn_lesson_seen,learn_role,learn_section,learn_section_status,learn_seed,learn_status,live_bump,live_versions,local_admin_read,local_admin_used,maps_take,meta_due,meta_inbound,meta_result,missed_call,my_request,oauth_client_get,oauth_client_register,oauth_code_new,oauth_code_use,outbox_due,outbox_rendered,outbox_result,outbox_unrendered,outside_reviews_sync,partner_portal,payout_methods,phone_box,phone_code_start,phone_code_verify,phone_keyword,phone_thread_for,price_review_todo,public_legal,public_site,purge_small,push_due,push_register,push_result,push_set_topics,push_state,push_test,push_unregister,quote_get,quote_keep,quote_make,rate_check,rate_limit,rate_limit_purge,redirect_for,retention_run,review_submit,reviews_public,rewards_tick,sale_id_for,sale_public,sales_tick,seller_act,seller_auth,seller_birthday_set,seller_bonus_codes,seller_delete,seller_home,seller_link_peek,seller_link_request,seller_link_use,seller_notices,seller_notices_read,seller_oauth,seller_password_set,seller_profile_save,seller_rewards,seller_sale,seller_session_close,seller_session_get,seller_session_open,seller_terms_accept,seo_compare_page,seo_draft_take,seo_draft_written,seo_industry_page,seo_page,seo_sitemap,seo_type_page,session_ended,session_revoke,setting_bool,setting_num,setting_text,shop_item,shop_list,shop_photo,signin_methods,site_checks_run,site_search,social_due,social_result,sso_jti_remember,staff_sign_in,staff_suspend,statement_draft_job,statement_lines,texts_due,texts_result,town_suggest,track_batch,trim_storage,unsubscribe_email,usage_collect,usage_paused,usage_set,visitor_place,visitor_score'::text);
-- the door: who gets in
select test.mk_staff('admin', 'admin'); select test.mk_staff('sales', 'sales'); select test.mk_staff('intake', 'intake'); select test.mk_staff('gone', 'sales');
update app.staff set active = false where id = test.id('staff:gone');
select test.throws('a suspended person is refused at once', format($$select app.door(%L, 'aal2', 'staff_read', 'whoami')$$, test.id('staff:gone')), 'do not have access');
select test.throws('one-step sign-in is refused', format($$select app.door(%L, 'aal1', 'staff_read', 'whoami')$$, test.id('staff:sales')), 'second step');
select test.throws('Sales cannot use an admin call', format($$select app.door(%L, 'aal2', 'admin_read', 'settings_list')$$, test.id('staff:sales')), 'administrators');
select test.throws('Intake cannot read leads', format($$select app.door(%L, 'aal2', 'staff_read', 'leads_list')$$, test.id('staff:intake')), 'Sales and administrators');
select test.throws('a name off the list is refused', format($$select app.door(%L, 'aal2', 'admin_do', 'drop_everything')$$, test.id('staff:admin')), 'not available');
select test.lives('Admin reads settings', format($$select app.door(%L, 'aal2', 'admin_read', 'settings_list')$$, test.id('staff:admin')));
select app.door(test.id('staff:admin'), 'aal2', 'admin_do', 'setting_set', '{"key":"quote_valid_days","value":7}');
select test.ok('every door write is in the audit log', exists (select 1 from app.audit_log where actor = test.id('staff:admin')::text and action = 'admin_do' and subject = 'setting_set')
  and exists (select 1 from app.audit_log where action = 'setting_set' and subject = 'quote_valid_days'));
select test.throws('a setting keeps its kind', format($$select app.door(%L, 'aal2', 'admin_do', 'setting_set', '{"key":"quote_valid_days","value":"seven"}')$$, test.id('staff:admin')), 'wrong kind');
select app.session_revoke('sid-1', 'test');
select test.ok('a revoked session is ended', app.session_ended('sid-1', test.id('staff:sales')));
select test.ok('a suspended person ends every session', app.session_ended('sid-any', test.id('staff:gone')) and not app.session_ended('sid-ok', test.id('staff:sales')));
select test.throws('an unknown role never signs in', $$select app.staff_sign_in('{"id":"00000000-0000-4000-8000-0000000000aa","email":"x@example.test","name":"X","role":"owner_of_all"}')$$, 'no access');
select app.local_admin_used(true, 's'); select app.local_admin_used(false, 's');
select test.ok('break-glass use is audited', exists (select 1 from app.audit_log where action = 'break_glass_sign_in') and exists (select 1 from app.audit_log where action = 'break_glass_refused'));
update app.staff set active = false where name like 'Local admin%';
select test.throws('the audit log cannot be changed', $$update app.audit_log set action = 'x' where true$$, 'cannot be changed');
select test.throws('events cannot be changed', $$delete from app.event where true$$, 'cannot be changed');


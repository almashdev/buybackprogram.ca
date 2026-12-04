-- REQ-148, REQ-167 (the reference brand 460da11c, 21dd81f3): the sitemap lists only live pages. REQ-667, REQ-680 (992a8d46, 0069):
-- a retired model's pages answer 410, so the sitemap never lists them.
select test.suite('45 sitemap live, retired models gone');
select test.eq('every model page in the sitemap is a live, indexable page', (
  select count(*) from jsonb_array_elements(app.seo_sitemap()) x, lateral (select regexp_match(x ->> 'path', '^/(worth|sell)/([a-z0-9-]+)(?:/([a-z0-9-]+))?$') m) p,
    lateral (select app.seo_page(p.m[1], p.m[2], p.m[3]) pg) q
  where p.m is not null and (q.pg ->> 'status' <> 'ok' or (q.pg ->> 'index')::boolean is not true)), 0::bigint);
select test.ok('the sitemap has model pages to check', (select count(*) from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' like '/worth/%') > 0);
update app.device_model set active = false where slug = 'iphone-13';
select test.ok('a retired model is gone', app.seo_gone_models() ? 'iphone-13');
select test.ok('and its pages leave the sitemap', not exists (select 1 from jsonb_array_elements(app.seo_sitemap()) x where x ->> 'path' ~ '^/(worth|sell)/iphone-13(/|$)'));
select test.ok('an active model is never gone', not (app.seo_gone_models() ? 'iphone-14'));
update app.device_model set active = true where slug = 'iphone-13';
select test.ok('a model bought again is live again', not (app.seo_gone_models() ? 'iphone-13'));
set role service_role;
select test.lives('the web role reads the list', $$select app.seo_gone_models()$$);
reset role;
select test.ok('a browser role cannot', not has_function_privilege('anon', 'app.seo_gone_models()', 'execute'));

-- 0069 Retired device model pages answer 410 Gone (REQ-667, REQ-612, REQ-680 from the reference brand 992a8d46: off-market pages
-- answer 410 so search engines drop them sooner). For BuyBack an off-market page is the page of a model we no longer
-- buy (app.device_model.active false): /worth/<slug>, /sell/<slug>[/<place>] and /fr/valeur/<slug>. src/proxy.ts reads
-- the list (cached five minutes, last good copy kept) and answers 410 before the page renders. A model that comes back
-- (active again) answers 200 at the next read. docs/changes/0069_retired_model_gone.md.
create function app.seo_gone_models() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(jsonb_agg(m.slug order by m.slug), '[]'::jsonb) from app.device_model m
   where not m.active and not exists (select 1 from app.device_model a where a.active and m.slug = any (a.synonyms))
$$;
revoke all on function app.seo_gone_models() from public, anon, authenticated;
grant execute on function app.seo_gone_models() to service_role;

update app.schema_marker set version = 69, applied_at = now();

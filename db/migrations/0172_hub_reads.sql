-- 0172_hub_reads: pages the hub could not show yet are on its list (platform REQ-038). See docs/changes/.
-- every read still runs through the door as the person who asks: their role decides, as on the page itself
insert into app.hub_door_allow (call, name, area, label, path) values
  ('staff_read', 'data_checks', 'work', 'Data checks', '/staff/data-checks')
on conflict do nothing;

update app.schema_marker set version = 172, applied_at = now();

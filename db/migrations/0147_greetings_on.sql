-- 0147 Holiday greetings are on (almash REQ-132). The hub has sent the list of people who texted STOP, so nobody on it is greeted.
--   * Nothing goes out while our mailing address in Settings is empty, or before the list has arrived. An Admin stops all greetings with one switch.

update app.greeting_settings set enabled = true where id;

update app.schema_marker set version = 147, applied_at = now();

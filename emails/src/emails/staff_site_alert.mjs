import { hero, facts, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_site_alert', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A site health check fails.', timing: 'At once, at most once an hour per check',
  subject: 'Site check failed: {{check_name}}',
  preheader: '{{detail}}',
  body: [
    hero('Site alert', 'A site check is failing', 'The check: {{check_name}}.'),
    notice('alert', 'What it found', '{{detail}}'),
    facts(['Since', '{{since}}'], ['Check', '{{check_code}}']),
    button('Open site health', '@staff_health'),
  ],
};

import { hero, facts, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_site_recovered', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A failing site health check passes again.', timing: 'At once, at most once an hour per check',
  subject: 'Recovered: {{check_name}}',
  preheader: '{{detail}}',
  body: [
    hero('Recovered', 'A site check is passing again', 'The check: {{check_name}}.'),
    notice('info', 'Now', '{{detail}}'),
    facts(['Since', '{{since}}'], ['Check', '{{check_code}}']),
    button('Open site health', '@staff_health'),
  ],
};

import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_evening', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The evening digest of each role: what happened today and what is still open. Sent only when there is something to say.', timing: 'Daily at the hour in Settings (6 p.m. Toronto time)',
  subject: '{{role_name}}: {{day}}, today and still open',
  preheader: '{{count_line}}, each opens the exact page.',
  body: [
    hero('{{role_name}} evening digest', 'Good evening, {{first_name}}', 'What happened today, and what is still open tonight.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

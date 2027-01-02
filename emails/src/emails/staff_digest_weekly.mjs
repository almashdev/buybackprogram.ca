import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_weekly', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The weekly digest of each role: last week in numbers beside the week before, and what is stuck. Sent only when there is something to say.', timing: 'Monday at the hour in Settings (8 a.m. Toronto time)',
  subject: '{{role_name}}: the week of {{day}}',
  preheader: '{{count_line}}: the numbers first, then what is stuck.',
  body: [
    hero('{{role_name}} weekly digest', 'Good morning, {{first_name}}', 'The week of {{day}} in numbers, then what has waited too long.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

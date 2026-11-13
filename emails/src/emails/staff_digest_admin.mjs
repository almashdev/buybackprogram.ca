import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_admin', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The morning digest for Admin, sent only when something is waiting.', timing: 'Daily at 7:45 a.m. Toronto time',
  subject: 'Your Admin list for {{day}}',
  preheader: '{{item_count}} things are waiting.',
  body: [
    hero('Admin digest', 'Good morning, {{first_name}}', 'What is waiting today: the whole desk.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

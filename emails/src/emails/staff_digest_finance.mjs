import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_finance', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The morning digest for Finance, sent only when something is waiting.', timing: 'Daily at 7:45 a.m. Toronto time',
  subject: 'Your Finance list for {{day}}',
  preheader: '{{item_count}} things are waiting.',
  body: [
    hero('Finance digest', 'Good morning, {{first_name}}', 'What is waiting today: payouts and ID checks.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

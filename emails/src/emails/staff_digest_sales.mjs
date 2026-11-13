import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_sales', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The morning digest for Sales, sent only when something is waiting.', timing: 'Daily at 7:45 a.m. Toronto time',
  subject: 'Your Sales list for {{day}}',
  preheader: '{{item_count}} things are waiting.',
  body: [
    hero('Sales digest', 'Good morning, {{first_name}}', 'What is waiting today: leads and offers.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

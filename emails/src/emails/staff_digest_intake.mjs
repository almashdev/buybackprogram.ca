import { hero, button, rows } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_digest_intake', audience: 'staff_intake', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'The morning digest for Intake, sent only when something is waiting.', timing: 'Daily at 7:45 a.m. Toronto time',
  subject: 'Your Intake list for {{day}}',
  preheader: '{{item_count}} things are waiting.',
  body: [
    hero('Intake digest', 'Good morning, {{first_name}}', 'What is waiting today: devices.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    button('Open the portal', '@staff_home'),
  ],
};

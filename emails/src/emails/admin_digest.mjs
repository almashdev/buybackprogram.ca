import { hero, button, rows, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'admin_digest', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: true,
  trigger: 'Staff emails held for an Admin since the last summary (Settings, Emails to you).', timing: 'Daily from 7:00 a.m. Toronto time, only when something was held',
  subject: 'Your daily summary: {{item_count}} updates',
  preheader: 'Nothing here needed you at once.',
  body: [
    hero('Daily summary', 'Good morning, {{first_name}}', '{{item_count}} updates since the last summary. Nothing here needed you at once.'),
    rows('items', '{{label}}', '{{count}}', '{{url}}'),
    small('Choose which emails come at once under Settings, Emails to you.'),
    button('Open the Admin portal', '@admin_settings'),
  ],
};

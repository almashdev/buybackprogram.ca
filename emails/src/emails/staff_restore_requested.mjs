import { hero, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_restore_requested', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A suspended staff member asked for access back.', timing: 'At once, once a day at most',
  subject: '{{staff_name}} asks for access back',
  preheader: 'Restore it on Staff access.',
  body: [
    hero('Staff access', '{{staff_name}} asks for access back', 'Their account was paused after days without the portal.'),
    button('Open staff access', '@admin_staff_access'),
  ],
};

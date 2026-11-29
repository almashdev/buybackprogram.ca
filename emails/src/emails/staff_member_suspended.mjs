import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_member_suspended', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A staff account was suspended after days without the portal.', timing: 'At once',
  subject: '{{staff_name}} was suspended',
  preheader: 'No use of the portal for {{days}} days.',
  body: [
    hero('Staff access', '{{staff_name}} was suspended', 'No use of the portal for {{days}} days in a row.'),
    p('They see only the restore page and can ask for access back. Restore it on Staff access when they are ready to work.'),
    button('Open staff access', '@admin_staff_access'),
  ],
};

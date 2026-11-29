import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_suspended', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A staff account was suspended after days without the portal.', timing: 'At once',
  subject: 'You no longer have access',
  preheader: 'Click here to restore it.',
  body: [
    hero('Your access', 'You no longer have access', 'Hi {{first_name}}, your portal access was paused after {{days}} days in a row without use.'),
    p('Ask for it back and an Admin will restore it. You get an email the moment it is back.'),
    button('Click here to restore it', '@staff_restore'),
  ],
};

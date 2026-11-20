import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_access_restored', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'An Admin restored a suspended staff account.', timing: 'At once',
  subject: 'Your access is back',
  preheader: 'Welcome back.',
  body: [
    hero('Your access', 'Your access is back', 'Hi {{first_name}}, an Admin restored your portal access.'),
    p('Use the portal at least every few days to keep it.'),
    button('Open the portal', '@staff_home'),
  ],
};

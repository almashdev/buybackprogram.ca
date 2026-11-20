import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_inactive_warning', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A staff member has not used the portal for a few days.', timing: 'Once, on the warning day',
  subject: 'Open the portal to keep your access',
  preheader: 'Your access pauses after {{days}} days without use.',
  body: [
    hero('Your access', 'Keep your access', 'Hi {{first_name}}, you have not used the BuyBack portal for a few days.'),
    p('Access pauses after {{days}} days in a row without use. Open the portal within {{days_left}} days to keep it.'),
    button('Open the portal', '@staff_home'),
  ],
};

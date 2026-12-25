import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_plan_ended', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The included Pro of a page reached its last day, or an Admin ended it.', timing: 'At once',
  subject: 'Your page is on the Free plan',
  preheader: 'Your page stays up.',
  body: [
    hero('Your page', 'Your page is on the Free plan', 'Hi {{first_name}}, your {{plan_name}} plan ended. Your page stays up on the BuyBack Program address.'),
    p('Your page shows the first devices in your list, up to the limit of the Free plan. Your own web address, if you had one, stops.'),
    button('Open my page', '@staff_my_page'),
  ],
};

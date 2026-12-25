import { hero, p, when, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_plan_granted', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'An Admin included Pro for the page of a person in Sales.', timing: 'At once',
  subject: '{{plan_name}} is included for your page',
  preheader: 'Nothing to pay.',
  body: [
    hero('Your page', '{{plan_name}} is included for your page', 'Hi {{first_name}}, there is nothing to pay.'),
    p('Show as many devices as you like, with no "Powered by" line, and use your own web address if you have one.'),
    when('has_until', p('It is included until {{until}}.')),
    button('Open my page', '@staff_my_page'),
  ],
};

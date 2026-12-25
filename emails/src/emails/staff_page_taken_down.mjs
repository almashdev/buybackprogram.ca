import { hero, facts, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_page_taken_down', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'An Admin took down the page of a person in Sales.', timing: 'At once',
  subject: 'Your page was taken down',
  preheader: 'The reason, and what to do.',
  body: [
    hero('Your page', 'Your page was taken down', 'Hi {{first_name}}, an Admin took your page off the site.'),
    facts(['Reason', '{{reason}}']),
    p('Correct your page, then ask an Admin to allow it again. After that you can publish it.'),
    button('Open my page', '@staff_my_page'),
  ],
};

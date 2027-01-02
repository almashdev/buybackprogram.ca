import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_partner_ending', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A partner ends the partnership on their page.', timing: 'At once',
  subject: '{{partner_name}} ends the partnership',
  preheader: 'The last day is {{last_day}}.',
  body: [
    hero('Partner program', 'A partner leaves', '{{partner_name}} ended the partnership on their page.'),
    facts(['Last day', '{{last_day}}'], ['After that', 'New sales earn nothing. What was earned is still owed.']),
    button('Open the partner', '@admin_partner'),
  ],
};

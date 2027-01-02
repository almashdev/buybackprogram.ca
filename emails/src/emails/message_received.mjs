import { hero, facts, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'message_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller answers by email on a sale that is still open.', timing: 'At once, once for each time they wait for us',
  subject: 'We have your message about your {{device_name}}',
  preheader: 'Our team reads it and replies {{reply_time}}.',
  body: [
    hero('Your sale', 'We have your message', 'Our team reads it and replies {{reply_time}}.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}']),
    p('There is nothing more to do. Anything to add? Reply to this email and it stays with your sale.'),
    button('Open my sale', '@sale'),
  ],
};

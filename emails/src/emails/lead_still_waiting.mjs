import { hero, p } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'lead_still_waiting', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff press Write to everybody who waits, after they read who and what. The words are a setting. Never to a person who asked for no email, was written to today, or has a person or an agent working on it.', timing: 'At once, by day',
  subject: '{{subject}}',
  preheader: 'We have your message, and a person answers you.',
  body: [
    hero('BuyBack Program', '{{subject}}', ''),
    p('Hello {{first_name}},'),
    p('{{words}}'),
  ],
};

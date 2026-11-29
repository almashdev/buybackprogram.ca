import { hero, p } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'account_deleted', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller deletes their account.', timing: 'At once',
  subject: 'Your BuyBack Program account is deleted',
  preheader: 'Your details were removed.',
  body: [
    hero('Account deleted', 'Goodbye, {{first_name}}', 'Your name, contact details, payout details and photos were removed.'),
    p('Records of completed sales are kept without your details, as tax and second-hand goods law require. You are welcome back any time.'),
  ],
};

import { hero, small, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_account_created', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller accepts their first offer.', timing: 'At once',
  subject: 'Your BuyBack Program account',
  preheader: 'Choose a password to follow your sales.',
  body: [
    hero('Your account', 'Welcome, {{first_name}}', 'Your account shows every sale, its signed bill of sale and your payouts.'),
    button('Choose my password', '@account_set'),
    small('The link works for 7 days. You can also sign in any time with a link sent to this email address.'),
  ],
};

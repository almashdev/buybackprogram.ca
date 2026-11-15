import { hero, p, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'accounts_merged', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An Admin joins two accounts of the same person into one. Sent to both addresses.', timing: 'At once',
  subject: 'Your BuyBack Program accounts are now one',
  preheader: 'Every sale, payout and update is in one place.',
  body: [
    hero('Your account', '{{first_name}}, your accounts are now one', 'You asked us to bring them together, so everything is in one place.'),
    facts(['Joined with', '{{other_email}}']),
    p('Your sales, signed papers, ID check, payouts and updates are all in the one account now. You can sign in with either email address.'),
    button('Open my account', '@account'),
    small('Did not ask for this? Reply to this email and we will look into it right away.'),
  ],
};

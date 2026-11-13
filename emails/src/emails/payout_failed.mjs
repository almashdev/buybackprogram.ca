import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'payout_failed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A payout cannot be sent or comes back.', timing: 'At once',
  subject: 'We could not send your {{amount}} payout',
  preheader: 'Check your payout details so we can send it again.',
  body: [
    hero('Payout held', 'Your payout did not go through', 'Sale {{sale_code}}: {{amount}} is still yours.'),
    p('This usually means the email address for the e-Transfer was not accepted. Sign in, check your payout details, and we send it again.'),
    button('Check my payout details', '@account'),
  ],
};

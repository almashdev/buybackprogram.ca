import { hero, small, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'account_password_reset', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller asks to choose a new password.', timing: 'At once',
  subject: 'Choose a new BuyBack Program password',
  preheader: 'The link works for 30 minutes.',
  body: [
    hero('Password', 'Choose a new password', 'This link works once, for 30 minutes.'),
    button('Choose a new password', '@account_reset'),
    small('If you did not ask for this you can ignore this email. Your password stays as it is.'),
  ],
};

import { hero, small, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'account_sign_in_link', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller asks for a sign-in link.', timing: 'At once',
  subject: 'Your BuyBack Program sign-in link',
  preheader: 'It works for 30 minutes.',
  body: [
    hero('Sign in', 'Your sign-in link', 'This link opens your account. It works once, for 30 minutes.'),
    button('Sign me in', '@account_in'),
    small('If you did not ask for this link you can ignore this email. Nobody can sign in without it.'),
  ],
};

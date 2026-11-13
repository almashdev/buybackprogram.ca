import { hero, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'account_sign_in_link', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller asks for the link to their request page.', timing: 'At once',
  subject: 'Your link to your BuyBack Program request',
  preheader: 'Open your request with this link.',
  body: [
    hero('Your link', 'Open your request', 'This link opens your request page. Keep it private.'),
    button('Open my request', '@my_request'),
    small('If you did not ask for this link you can ignore this email.'),
    p('The link shows your quote, what you sent us and the next step.'),
  ],
};

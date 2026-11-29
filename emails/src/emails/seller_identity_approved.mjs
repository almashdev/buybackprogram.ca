import { hero, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_identity_approved', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance approve an ID.', timing: 'At once',
  subject: 'Your ID is confirmed',
  preheader: 'Nothing more is needed.',
  body: [
    hero('ID confirmed', 'Thanks, {{first_name}}. Your ID is confirmed.', 'You will not be asked again for a long while.'),
    button('Open my account', '@account'),
  ],
};

import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'offer_expired', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An offer passes its last day without an answer.', timing: 'At once',
  subject: 'Your offer for your {{device_name}} has ended',
  preheader: 'Get a fresh quote in a few seconds.',
  body: [
    hero('Offer ended', 'Your offer has passed its last day', 'The offer of {{offer_price}} for your {{device_name}} was held until {{offer_valid_until}}.'),
    p('Still want to sell? Get a fresh quote in a few seconds, or reply to this email and we will reopen your offer at the current price.'),
    button('Get a new quote', '@estimator'),
  ],
};

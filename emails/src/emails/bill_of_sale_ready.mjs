import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bill_of_sale_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff accept an offer for the seller, by phone or at the counter.', timing: 'At once',
  subject: 'Sign the bill of sale for your {{device_name}}',
  preheader: 'One page, two minutes.',
  body: [
    hero('Ready to sign', '{{first_name}}, one signature to go', 'You accepted our offer of {{offer_price}} for your {{device_name}}.'),
    p('Sign the bill of sale online. It asks for your name, your address and how you want to be paid. We send your label or drop-off time as soon as it is signed.'),
    button('Sign the bill of sale', '@sale'),
  ],
};

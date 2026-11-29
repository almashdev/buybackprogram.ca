import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_offer_declined', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller declines an offer.', timing: 'At once',
  subject: 'Offer declined: {{device_name}}',
  preheader: 'The reason is on the sale.',
  body: [
    hero('Offer declined', 'A seller declined the offer', '{{reason}}'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

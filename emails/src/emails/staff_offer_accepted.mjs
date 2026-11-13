import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_offer_accepted', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller accepts an offer and signs.', timing: 'At once',
  subject: 'Offer accepted: {{device_name}}',
  preheader: 'Send the label or book the drop-off.',
  body: [
    hero('Offer accepted', 'A seller accepted and signed', '{{route_label}}'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

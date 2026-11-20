import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_final_offer_signed', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller signs for the price changes and accepts the final offer.', timing: 'At once',
  subject: 'Final offer signed: {{sale_code}}',
  preheader: 'The payout can be prepared.',
  body: [
    hero('Payout due', 'A seller signed for the final offer', 'The signed acceptance is on the sale. The payout can be prepared.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}'], ['Signed by', '{{signer_name}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

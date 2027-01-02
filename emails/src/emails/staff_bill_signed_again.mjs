import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_bill_signed_again', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller signs the bill of sale again after staff asked for it.', timing: 'At once',
  subject: 'Bill of sale signed again: {{sale_code}}',
  preheader: 'The sale goes on.',
  body: [
    hero('Signed again', 'The new bill of sale is signed', 'The sale goes on. A payout that waited for it has to be prepared again.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Signed by', '{{signer_name}}'], ['Signed', '{{signed_at}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

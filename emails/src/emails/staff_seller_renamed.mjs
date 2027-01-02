import { hero, p, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_seller_renamed', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller changes the name on the account while a sale is open.', timing: 'At once',
  subject: 'A seller changed their name: {{sale_code}}',
  preheader: 'Check the bill of sale.',
  body: [
    hero('Name changed', 'A seller corrected their name', 'Look at the bill of sale. When the signed name is wrong, ask for a new signature on the sale.'),
    facts(['Sale', '{{sale_code}}'], ['Before', '{{old_name}}'], ['Now', '{{new_name}}']),
    p('An ID that was approved for the old name is looked at again, and a payout that was prepared starts over.'),
    button('Open the sale', '@staff_sale'),
  ],
};

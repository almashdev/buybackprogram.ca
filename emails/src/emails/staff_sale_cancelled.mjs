import { hero, facts, p, button, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_sale_cancelled', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A sale that was accepted is cancelled, by the seller or by our team.', timing: 'At once',
  subject: 'Sale cancelled: {{sale_code}}',
  preheader: 'Who cancelled it, and why.',
  body: [
    hero('Sale cancelled', '{{who}} cancelled a sale', '{{reason}}'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    p('A payout that was not sent yet is void. Nothing is owed for this sale.'),
    when('to_void', [p('Void the {{to_void}}, so nobody uses it and we do not pay for it.')]),
    button('Open the sale', '@staff_sale'),
  ],
};

import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_payout_due', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The final price of a sale is settled.', timing: 'At once',
  subject: 'Payout due: {{final_price}} for {{sale_code}}',
  preheader: 'Prepare and send it.',
  body: [
    hero('Payout due', 'A payout is ready to prepare', 'The promise to the seller: {{payout_time}}.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open payouts', '@staff_payouts'),
  ],
};

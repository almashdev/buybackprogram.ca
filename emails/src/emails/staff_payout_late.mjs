import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_payout_late', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A payout passes the promised time with nothing blocking it.', timing: 'Once per payout',
  subject: 'Late payout: {{amount}} for {{sale_code}}',
  preheader: 'Past the promised time.',
  body: [
    hero('Late payout', 'A payout is past the promised time', 'Nothing blocks it. The promise to the seller: {{payout_time}}.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open payouts', '@staff_payouts'),
  ],
};

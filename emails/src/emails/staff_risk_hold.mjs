import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_risk_hold', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A device is flagged on its IMEI check, or a payout day does not match the bank.', timing: 'At once',
  subject: 'Hold: {{device_name}}',
  preheader: 'Needs a decision before any money moves.',
  body: [
    hero('On hold', 'This needs a decision', '{{device_name}}'),
    facts(['Reference', '{{sale_code}}']),
    button('Open payouts', '@staff_payouts'),
  ],
};

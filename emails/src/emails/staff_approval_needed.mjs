import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_approval_needed', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'Finance prepare a payout above the Finance limit, or an Admin records a correction.', timing: 'At once',
  subject: 'Approval needed: {{amount}} for {{sale_code}}',
  preheader: 'A payout waits for a second person.',
  body: [
    hero('Approval needed', 'A payout needs your approval', 'It is above the Finance limit, or it is a correction. The person who prepared it cannot approve it.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{amount}}']),
    button('Open approvals', '@staff_approvals'),
  ],
};

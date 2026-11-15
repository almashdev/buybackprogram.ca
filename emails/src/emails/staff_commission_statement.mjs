import { hero, facts, when, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_commission_statement', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'An Admin locks a month of commissions. One to each person with commission that month.', timing: 'At once',
  subject: 'Your commission for {{month_label}}: {{amount}}',
  preheader: '{{devices}} paid devices at {{per_device}} each.',
  body: [
    hero('Commission', '{{first_name}}, your {{month_label}} commission', 'Thank you for every sale you brought in.'),
    facts(['Paid devices', '{{devices}}'], ['Per device', '{{per_device}}'], ['Commission', '{{amount}}']),
    when('has_taken_back', p('{{taken_back}} came off for payouts corrected down after they were sent. The sales are listed on your commissions page.')),
    button('Open my commissions', '@staff_commissions'),
  ],
};

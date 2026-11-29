import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_ledger_statement', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'On the 1st, the books post last month and send Finance the result.', timing: 'Monthly job',
  subject: 'The books for {{month_label}}',
  preheader: 'Income {{income}}, expenses {{expenses}}, net {{net}}.',
  body: [
    hero('Accounting', 'The books for {{month_label}}', 'Every payout, fee, shop sale, commission and expense of the month is posted.'),
    p('Income {{income}}. Expenses {{expenses}}. Net income {{net}}.'),
    p('Net GST/HST for the month (line 109): {{net_tax}}. Still owed to sellers, staff and partners: {{owed}}.'),
    p('Check the profit and loss and the GST/HST return, add any expense still missing, then close the month on Accounting.'),
    button('Open the books', '@staff_accounting'),
  ],
};

import { hero, small, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'payout_sent', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance record a payout as sent.', timing: 'At once',
  subject: 'You have been paid {{amount}}',
  preheader: 'Your payout for sale {{sale_code}} is on its way.',
  body: [
    hero('Paid', '{{first_name}}, your payout is sent', 'Thank you for selling your {{device_name}} to us.'),
    figure('Sent to you', '{{amount}}', 'By {{payout_method}}. Reference ending {{reference}}.'),
    button('See my sale', '@sale'),
    small('An Interac e-Transfer can take up to 30 minutes to arrive. If you do not have autodeposit, look for the deposit email from your bank.'),
  ],
};

import { hero, facts, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'invoice_cancelled', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance or an Admin voids an invoice that was emailed.', timing: 'At once',
  subject: 'Cancelled: invoice {{invoice_number}}',
  preheader: 'There is nothing to pay.',
  footer: 'You are receiving this because {{from_name}} sent you an invoice.',
  body: [
    hero('Invoice', 'This invoice is cancelled', 'Hi {{first_name}}, we cancelled invoice {{invoice_number}}. Please do not pay it.'),
    facts(['Invoice', '{{invoice_number}}'], ['It was for', '{{total}}'], ['To pay now', '$0']),
    small('Did you pay it already? Reply to this email and we sort it out.'),
  ],
};

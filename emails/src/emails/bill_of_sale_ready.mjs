import { hero, p, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bill_of_sale_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff ask the seller to sign the bill of sale again.', timing: 'At once, and again when staff resend it. Unsigned after 3 and 7 days (settings): once more each',
  subject: 'Please sign the bill of sale for your {{device_name}} again',
  preheader: 'One page, two minutes. Nothing is paid before you sign.',
  body: [
    hero('Sign again', '{{first_name}}, we need a new signature', 'Your bill of sale for your {{device_name}} has to be signed again.'),
    facts(['Sale', '{{sale_code}}'], ['Why', '{{reason}}']),
    p('Sign in to your account and sign with the name on your account. Is that name wrong? Correct it in your profile first. The price and how you are paid stay the same.'),
    button('Sign the bill of sale', '@account_sale'),
    small('Your earlier copy is kept and marked as replaced. Your payout waits until you sign.'),
  ],
};

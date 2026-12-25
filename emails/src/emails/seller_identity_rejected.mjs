import { hero, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_identity_rejected', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance ask for a new picture of an ID, and again after one day and three days while none came.', timing: 'At once, then between 9 am and 8 pm',
  subject: 'One thing to fix on your ID',
  preheader: 'Send the new picture and we carry on.',
  body: [
    hero('Your ID', 'One thing to fix', 'We could not confirm your ID yet. This is all that is left to do.'),
    notice('alert', 'What to fix', '{{reason}}'),
    button('Send the new picture', '@sale'),
  ],
};

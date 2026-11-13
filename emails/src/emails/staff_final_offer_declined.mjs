import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_final_offer_declined', audience: 'staff_intake', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller declines the final offer.', timing: 'At once',
  subject: 'Final offer declined: {{sale_code}}',
  preheader: 'Send the device back.',
  body: [
    hero('Return needed', 'A seller declined the final offer', 'Send the device back within {{return_days}} days.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

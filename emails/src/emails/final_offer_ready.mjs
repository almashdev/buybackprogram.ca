import { hero, p, figure, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'final_offer_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The inspection finds a lower grade than the seller described.', timing: 'At once',
  subject: 'Your final offer for your {{device_name}}: {{final_price}}',
  preheader: 'Accept it, or have your device sent back free.',
  body: [
    hero('Final offer', 'We inspected your device', 'Its condition differs from what was described, so the offer changed.'),
    figure('Final offer', '{{final_price}}', 'The first offer was {{offer_price}}.'),
    notice('info', 'What we found', '{{reason}}'),
    button('See the photos and answer', '@sale'),
    p('Accept it and we pay you {{payout_time}}. Decline it and we send your device back within {{return_days}} days at no cost. Please answer by {{answer_by}}.'),
  ],
};

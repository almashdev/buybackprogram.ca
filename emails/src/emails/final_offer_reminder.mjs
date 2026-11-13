import { hero, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'final_offer_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A final offer has had no answer half way through its window.', timing: 'Once',
  subject: 'Your final offer of {{final_price}} is waiting',
  preheader: 'Accept it, or have your device sent back free.',
  body: [
    hero('Waiting for you', 'Your final offer needs an answer', 'We are holding your {{device_name}} safely until you decide.'),
    figure('Final offer', '{{final_price}}', 'Please answer by {{answer_by}}.'),
    button('Answer my final offer', '@sale'),
  ],
};

import { hero, p, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'offer_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An offer is still open a set number of hours before its last day.', timing: 'Once, before expiry (setting offer_reminder_hours)',
  subject: 'Your {{offer_price}} offer ends {{offer_valid_until}}',
  preheader: 'Your offer for your {{device_name}} is still open.',
  body: [
    hero('Offer ending soon', 'Your offer is still open', 'Prices move, so an offer is held for a set number of days.'),
    figure('Our offer', '{{offer_price}}', 'For your {{device_name}}. Held until {{offer_valid_until}}.'),
    button('Accept my offer', '@sale'),
    p('Questions first? Reply to this email. We reply {{reply_time}}.'),
  ],
};

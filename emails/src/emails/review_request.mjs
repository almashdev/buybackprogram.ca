import { hero, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'review_request', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Some days after a seller is paid (setting), once, unless the sale was repriced down or the seller wrote to us lately.', timing: 'Daily job',
  subject: 'How did selling your {{device_name}} go?',
  preheader: 'One minute, five stars or one. Your words help other sellers.',
  body: [
    hero('Your review', '{{first_name}}, how did we do?', 'You sold us your {{device_name}}. Tell other sellers how it went.'),
    p('Pick a rating and write a sentence or two. We publish reviews as written, with your first name and initial only.'),
    button('Leave a review', '@sale_review'),
    small('We ask once and remind you once. A low rating is published like any other; we only hide abuse or private details.'),
  ],
};

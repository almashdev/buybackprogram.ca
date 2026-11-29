import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'review_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A week (setting) after the review request, when no review came. Once only.', timing: 'Daily job',
  subject: 'A minute for a review of your sale?',
  preheader: 'This is the only reminder we send.',
  body: [
    hero('Your review', '{{first_name}}, one minute?', 'Your review of sale {{sale_code}} helps other people choose where to sell.'),
    p('This is the only reminder. If you would rather not, there is nothing to do.'),
    button('Leave a review', '@sale_review'),
  ],
};

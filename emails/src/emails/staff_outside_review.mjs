import { hero, facts, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_outside_review', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A new review shows on the business profile. Urgent tier for 1 or 2 stars.', timing: 'When the profile reviews sync',
  subject: 'New {{rating}} star review on the business profile',
  preheader: 'From {{display_name}}. Answer it on the business profile.',
  body: [
    hero('Review', 'A new review on the business profile', 'From {{display_name}}'),
    facts(['Rating', '{{rating}} of 5'], ['From', '{{display_name}}']),
    p('"{{review_text}}"'),
    button('Open reviews', '@staff_reviews'),
  ],
};

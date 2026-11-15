import { hero, facts, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_review_received', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller leaves a review. Urgent tier for 1 or 2 stars.', timing: 'At once',
  subject: 'New {{rating}} star review: {{sale_code}}',
  preheader: 'Publish it as written, or hide it with a reason.',
  body: [
    hero('Review', 'A seller left a review', '{{device_name}}'),
    facts(['Sale', '{{sale_code}}'], ['Rating', '{{rating}} of 5']),
    p('"{{review_text}}"'),
    button('Open reviews', '@staff_reviews'),
  ],
};

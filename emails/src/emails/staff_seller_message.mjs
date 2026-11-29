import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_seller_message', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller writes from their sale page.', timing: 'At once',
  subject: 'A seller wrote about {{sale_code}}',
  preheader: 'Answer from the sale page.',
  body: [
    hero('Seller message', 'A seller is waiting for an answer', 'Sale {{sale_code}}.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Amount', '{{final_price}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

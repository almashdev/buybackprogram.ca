import { hero, facts, notice, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_device_test_differs', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The device test at the bench finds a different result from the seller\'s own test.', timing: 'At once',
  subject: 'Device test differs from the seller\'s test: {{sale_code}}',
  preheader: 'The seller may ask about it.',
  body: [
    hero('Device tests', 'Our test found something different', 'Each of these checks was tested twice at the bench.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}']),
    notice('info', 'What differs', '{{differences}}'),
    button('Open the sale', '@staff_sale'),
  ],
};

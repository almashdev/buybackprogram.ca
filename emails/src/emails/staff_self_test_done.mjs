import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_self_test_done', audience: 'staff_intake', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A seller sends the results of the self-test.', timing: 'At once',
  subject: 'Seller self-test done: {{sale_code}}',
  preheader: '{{passed}} passed, {{failed}} failed, {{skipped}} skipped.',
  body: [
    hero('Device tests', 'A seller tested the phone', 'The results are on the sale, and beside each check of the device test at the bench.'),
    facts(['Sale', '{{sale_code}}'], ['Device', '{{device_name}}'], ['Passed', '{{passed}}'], ['Failed', '{{failed}}'], ['Skipped', '{{skipped}}']),
    button('Open the sale', '@staff_sale'),
  ],
};

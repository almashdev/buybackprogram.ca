import { hero, p, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'device_self_test_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The seller sends the results of the self-test run on the phone being sold.', timing: 'At once',
  subject: 'Your phone test results for your {{device_name}}',
  preheader: '{{passed}} passed, {{failed}} failed, {{skipped}} skipped.',
  body: [
    hero('Phone test', 'We have your test results', 'Thank you for testing your {{device_name}} before you send it.'),
    facts(['Passed', '{{passed}}'], ['Failed', '{{failed}}'], ['Skipped', '{{skipped}}']),
    p('Every result is on your sale page. We run the same tests when the phone arrives. A test that fails there can change the offer, and you see each result and photo before you decide.'),
    button('See your results', '@sale'),
  ],
};

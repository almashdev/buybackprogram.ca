import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_data_check', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff remind a seller of details to check on the account or a sale (at most once a day).', timing: 'When staff send it',
  subject: 'A detail to check on your BuyBack Program account',
  preheader: 'One or two details need a look before we can pay you.',
  body: [
    hero('A detail to check', 'Hi {{first_name}}, please check this', 'It keeps your payout on time.'),
    p('{{check_items}}'),
    p('Open your account to fix it. If it is already right, reply to this email and tell us.'),
    button('Open my account', '@account'),
  ],
};

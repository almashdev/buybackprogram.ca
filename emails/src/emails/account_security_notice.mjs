import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'account_security_notice', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A password, the name or the payout details change, or somebody signs in on a device the account never used.', timing: 'At once',
  subject: 'Security notice for your BuyBack Program account',
  preheader: '{{what}}.',
  body: [
    hero('Security notice', '{{what}}', 'We tell you about every change like this.'),
    p('If this was you, nothing more is needed. If it was not you, reply to this email right away and we will secure your account and hold any payout.'),
    button('Open my account', '@account'),
  ],
};

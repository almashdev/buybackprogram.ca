import { hero, facts, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_terms_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A partner has not signed the terms.', timing: '3 and 7 days (settings) after they were asked, then never again',
  subject: 'Reminder: the partner terms wait for your signature',
  preheader: '{{#if sign_by}}Sign by {{sign_by}} on your partner page.{{else}}Nothing is paid until you sign.{{/if}}',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', 'Your signature is still missing', 'For {{partner_name}}.'),
    facts({ label: 'Sign by', value: '{{sign_by}}', when: 'sign_by' }),
    p('{{#if sign_by}}What you earn after that day is held until you sign.{{else}}What you earn is held until you sign, and is paid then.{{/if}} Your link works the whole time.'),
    button('Read and sign', '@partner_terms'),
    small('Something in the terms is not clear? Reply to this email.'),
  ],
};

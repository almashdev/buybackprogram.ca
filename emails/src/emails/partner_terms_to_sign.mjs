import { hero, facts, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_terms_to_sign', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An Admin approves the partner terms or a changed version, or adds a partner.', timing: 'At once, one email for each version',
  subject: '{{#if again}}Our partner terms changed: please sign again{{else}}Please sign the partner program terms{{/if}}',
  preheader: '{{#if sign_by}}Sign by {{sign_by}} on your partner page.{{else}}Nothing is paid until you sign.{{/if}}',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', '{{#if again}}The terms changed{{else}}Terms to sign{{/if}}', 'For {{partner_name}}.'),
    p('The terms say what we pay for, when, and how either side ends the partnership. Read them on your page and sign there. It takes a few minutes.'),
    facts({ label: 'Sign by', value: '{{sign_by}}', when: 'sign_by' }),
    p('Your link works the whole time. {{#if sign_by}}What you earn after that day is held until you sign. What you earned before is paid as always.{{else}}What you earn is held until you sign, and is paid then.{{/if}}'),
    button('Read and sign', '@partner_terms'),
    small('The page is private to you. Questions? Reply to this email.'),
  ],
};

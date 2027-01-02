import { hero, facts, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_ending', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The partner or an Admin ends the partnership, or an Admin keeps it.', timing: 'At once, some days (setting) before the last day',
  subject: '{{#if stays}}Our partnership goes on{{else}}Our partnership ends on {{last_day}}{{/if}}',
  preheader: '{{#if stays}}Your link earns as before.{{else}}What you earned until then is still paid.{{/if}}',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', '{{#if stays}}The partnership goes on{{else}}The partnership ends{{/if}}', 'For {{partner_name}}.'),
    facts({ label: 'Last day', value: '{{last_day}}', when: 'last_day' }),
    p('{{#if stays}}New sales from your link earn your commission.{{else}}A sale counts when we pay the seller on or before that day. After it nothing more is earned. What you earned until then is still paid.{{/if}}'),
    button('Open my partner page', '@partner'),
    small('Is this not right? Reply to this email.'),
  ],
};

import { hero, p, each, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'outreach_bulk', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'A company on the outreach list, after an Admin approved the exact text. Only to a business address the company published itself, or with the consent noted.', timing: 'Weekdays in the day, at the daily limit of Settings. Two follow-ups at most, none after an answer, an unsubscribe, a bounce or a lead',
  subject: '{{subject}}',
  preheader: 'A message from BuyBack Program.',
  help: 'If you would rather not hear from us, unsubscribe below and we will not write again.',
  footer: 'You are receiving this because {{contact_reason}}.',
  body: [
    hero('BuyBack Program', '{{subject}}', ''),
    p('Hello,'),
    each('paragraphs', p('{{text}}')),
    button('How a bulk sale works', '@business_page'),
  ],
};

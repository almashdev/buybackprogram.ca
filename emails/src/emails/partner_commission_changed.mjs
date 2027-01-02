import { hero, facts, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_commission_changed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An Admin changes the commission of a referral partner.', timing: 'Some days (setting) before a lower amount starts; at once for a higher one',
  subject: '{{#if stays}}Your commission stays {{new_price}} a device{{else}}Your commission is {{new_price}} a device from {{from_day}}{{/if}}',
  preheader: '{{#if stays}}The change we told you about is cancelled.{{else}}Until then it is {{old_price}}.{{/if}}',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', '{{#if stays}}Your commission stays the same{{else}}Your commission changes{{/if}}', 'For {{partner_name}}.'),
    facts(['Commission', '{{new_price}} for each paid device'], ['From', '{{from_day}}'], ['Until then', '{{old_price}}']),
    p('{{#if stays}}The change we told you about is cancelled.{{else}}The new amount counts for each sale that is paid from that day on.{{/if}} What you already earned stays as it is.'),
    button('Open my partner page', '@partner'),
    small('Questions? Reply to this email.'),
  ],
};

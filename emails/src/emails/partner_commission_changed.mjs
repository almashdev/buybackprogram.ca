import { hero, facts, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_commission_changed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An Admin changes the commission of a referral partner.', timing: 'At once',
  subject: 'Your commission is now {{new_price}} a device',
  preheader: 'It was {{old_price}}.',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', 'Your commission changes', 'For {{partner_name}}.'),
    facts(['New commission', '{{new_price}} for each paid device'], ['Before', '{{old_price}}']),
    p('The new amount counts for each sale that is paid from now on. What you already earned stays as it is.'),
    button('Open my partner page', '@partner'),
    small('Questions? Reply to this email.'),
  ],
};

import { hero, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'partner_terms_signed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A partner signs the partner terms.', timing: 'At once',
  subject: 'Signed: the partner program terms',
  preheader: 'Your signed copy is ready to download.',
  footer: 'You are receiving this because you are a BuyBack Program referral partner.',
  body: [
    hero('Partner program', 'Signed, thank you', 'For {{partner_name}}, version {{terms_version}}.'),
    p('The signed copy has the text, who signed and when. It stays on your partner page.'),
    button('Download the signed PDF', '@partner_terms_copy'),
    small('Did you not sign this? Reply to this email.'),
  ],
};

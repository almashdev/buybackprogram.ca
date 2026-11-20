import { hero, p, figure, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'final_offer_signed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The seller signs for the price changes and accepts the final offer.', timing: 'At once',
  subject: 'You accepted {{final_price}} for your {{device_name}}',
  preheader: 'Your signed acceptance is on file.',
  body: [
    hero('Final offer', 'You accepted the final offer', 'Your signature for the price changes is on file.'),
    figure('You will be paid', '{{final_price}}', 'The first offer was {{offer_price}}.'),
    facts(['Signed by', '{{signer_name}}'], ['Signed on', '{{signed_at}}'], ['Record', '{{record}}']),
    p('We pay you {{payout_time}}. The test results, the photos and the words you signed stay on your sale page.'),
    button('Open your sale', '@sale'),
  ],
};

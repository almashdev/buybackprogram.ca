import { hero, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'seller_identity_rejected', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Finance reject an ID.', timing: 'At once',
  subject: 'We need a clearer photo of your ID',
  preheader: 'A quick retake fixes it.',
  body: [
    hero('ID not accepted', 'Please send your ID again', 'We could not confirm it from the photo.'),
    notice('alert', 'What to fix', '{{reason}}'),
    button('Open my account', '@account'),
  ],
};

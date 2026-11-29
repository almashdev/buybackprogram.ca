import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'text_fell_back', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A text to the seller could not be sent (the line refused it or was out of credits).', timing: 'At once, instead of the text',
  subject: 'A message about your sale {{sale_code}}',
  preheader: 'We tried to text you this.',
  body: [
    hero('Your sale', 'A message from our team', 'Sale {{sale_code}}: we tried to text you and it did not go through, so here it is by email.'),
    p('{{text_body}}'),
    button('Follow my sale', '@sale'),
  ],
};

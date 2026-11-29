import { hero, facts, button, steps } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'bill_of_sale_signed', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'The seller signs the bill of sale.', timing: 'At once',
  subject: 'Signed: your sale {{sale_code}}',
  preheader: 'Your signed bill of sale and what happens next.',
  body: [
    hero('Offer accepted', 'Thank you, {{first_name}}. It is signed.', 'Sale {{sale_code}}: {{offer_price}} for your {{device_name}}.'),
    facts(['Signed on', '{{signed_at}}'], ['Sale', '{{sale_code}}'], ['How you send it', '{{route_label}}']),
    button('See my sale and the signed copy', '@sale'),
    steps(['Get the device ready', 'Back up, sign out of your accounts, switch off any activation lock and erase it.'], ['Send it or drop it off', 'Your prepaid label or drop-off time arrives in a separate email.'], ['Get paid', 'We inspect the device and pay you {{payout_time}}.']),
  ],
};

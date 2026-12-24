import { hero, small, figure, price, when, button, steps } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'offer_ready', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Sales send the offer for a sell request.', timing: 'At once',
  subject: 'Your offer for your {{device_name}}: {{offer_price}}',
  preheader: 'Accept and sign online in two minutes.',
  body: [
    hero('Offer ready', '{{first_name}}, here is our offer', 'Accept it online and sign the bill of sale on the same page.'),
    figure('Our offer', '{{offer_price}}', 'For your {{device_name}}. Held until {{offer_valid_until}}.'),
    when('has_list', [price({ each: 'device_rows', total: ['Total', '{{offer_price}}'] })]),
    button('See and accept my offer', '@sale'),
    steps(['Accept and sign', 'One page: your name, your address and how you want to be paid.'], ['Send it or drop it off', '{{route_label}}. We send the steps as soon as you sign.'], ['Get paid', 'We inspect the device and pay you {{payout_time}}.']),
    small('The offer is based on the condition you described. If the condition differs when we inspect it, you get a revised offer. You can accept it, or decline it and have the device sent back at no cost.'),
  ],
};

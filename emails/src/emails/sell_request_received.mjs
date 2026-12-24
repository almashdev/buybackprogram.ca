import { hero, p, figure, price, facts, button, steps, when, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'sell_request_received', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A visitor sends a sell request from the estimator or the offer form.', timing: 'At once',
  subject: 'We got your sell request for your {{device_name}}',
  preheader: 'Your quote is saved. Here is what happens next.',
  body: [
    hero('Sell request received', 'Thanks, {{first_name}}. Your request is in.', 'We reply {{reply_time}} with your offer and how to send or drop off your device.'),
    when('has_list', [
      price({ each: 'device_rows', total: ['Total', '{{list_total}}'] }),
      when('has_ask', [small('"Ask us" means we have no current price for that device. A person prices it for you; it is not in the total.')]),
      small('Prices are based on your answers and held until {{quote_valid_until}}. We inspect each device on its own and confirm the final offer then.'),
    ], [when('has_quote', [
      figure('Your quote', '{{quote_price}}', 'For one {{device_name}}, {{storage}}, {{condition_label}}. Held until {{quote_valid_until}}.'),
      small('The quote is based on your answers. We confirm the final offer when we inspect the device.'),
    ], [p('We could not price this device online, so a person will send you an offer by email.')])]),
    facts(['Device', '{{device_name}}'], ['Storage', '{{storage}}', 'storage'], ['Condition', '{{condition_label}}', 'condition_label'], ['How you will send it', '{{route_label}}', 'route_label']),
    steps(['We confirm your offer', 'A person checks your request and replies by email or phone.'], ['You send or drop off the device', 'We send the steps for the route you chose.'], ['We inspect it and pay you', 'You get the final offer after inspection, then your payout.']),
    button('See your request', '@my_request'),
  ],
};

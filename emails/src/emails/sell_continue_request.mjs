import { hero, p, figure, button, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'sell_continue_request', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A visitor saved a quote with an email address and did not finish the sell request.', timing: 'One hour after the quote, once',
  subject: 'Your quote for your {{device_name}} is saved',
  preheader: 'Finish your sell request in one minute.',
  body: [
    hero('Your quote is saved', 'Pick up where you left off', 'Your quote is held until {{quote_valid_until}}.'),
    when('has_quote', [figure('Your quote', '{{quote_price}}', '{{device_name}}, {{storage}}, {{condition_label}}')]),
    p('Send the request and a person replies {{reply_time}} with your offer.'),
    button('Finish my sell request', '@my_request'),
  ],
};

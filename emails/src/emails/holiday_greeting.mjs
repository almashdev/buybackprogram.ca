import { hero, p, small, when, button, figure } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'holiday_greeting', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'A holiday from the list in Growth, Holiday greetings. Once a person and holiday, to everyone who agreed to our emails.', timing: 'On the day, 10 am to 6 pm Toronto time',
  subject: '{{greeting}}',
  preheader: '{{message}}',
  body: [
    hero('BuyBack Program', '{{greeting}}', ''),
    p('{{hello}}'),
    p('{{message}}'),
    when('has_code', [
      figure('A bonus for your next sale', '{{greeting_code}}', 'We pay {{extra}}. Good until {{code_last_day}}.'),
      small('Type the code on your sell request. It works once for each person, on one offer, and not with another bonus code. If we find the device is worth less, the bonus is the same percent of the final price.'),
    ]),
    when('has_offer', button('Get my price', '@home')),
  ],
};

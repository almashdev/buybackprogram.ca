import { hero, figure, steps, button, small, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'game_code', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A visitor claims the prize they won in the game.', timing: 'At once',
  subject: 'Your prize: {{prize_label}}',
  preheader: 'Code {{bonus_code}}, good until {{code_valid_until}}.',
  body: [
    hero('Prize code', 'Nice win, {{first_name}}', '{{prize_label}}.'),
    figure('Your code', '{{bonus_code}}', 'Good until {{code_valid_until}}.'),
    steps(['Get your quote', 'Pick your device, storage and condition. It takes a few seconds.'], ['Send the request with this email address', 'The bonus is added to your offer by itself. You can also type the code on the request.'], ['Get paid the bonus', 'It is paid with your sale, by the same payout.']),
    button('Get my quote', '@estimator'),
    when('has_min_sale', small('The bonus applies to a sale of {{min_sale}} or more. One code per sale.'), small('One code per sale.')),
  ],
};

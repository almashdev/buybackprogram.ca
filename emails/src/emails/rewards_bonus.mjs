import { hero, figure, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'rewards_bonus', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A Platinum or Diamond seller\'s birthday, or the holiday season day (rewards).', timing: 'Daily job',
  subject: 'A {{bonus}} bonus for you, {{first_name}}',
  preheader: '{{reason_text}}',
  body: [
    hero('Rewards', 'A bonus for you, {{first_name}}', '{{reason_text}}'),
    figure('Your bonus', '{{bonus}}', 'Code {{bonus_code}}, good until {{code_valid_until}}.'),
    p('Get a quote and send your request with this email address; the bonus is added to the offer by itself.'),
    button('Get my quote', '@estimator'),
    small('One code per seller, used on one sale.'),
  ],
};

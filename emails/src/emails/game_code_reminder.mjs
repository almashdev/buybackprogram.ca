import { hero, figure, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'game_code_reminder', audience: 'seller', category: 'marketing', from: FROM.sales, digest: false,
  trigger: 'A prize code three days from its last day, not used yet, when the person agreed to marketing email. Once.', timing: 'Daily job',
  subject: 'Your prize code ends {{code_valid_until}}',
  preheader: '{{prize_label}}, still waiting for you.',
  body: [
    hero('Prize code', 'Your bonus is still here', '{{prize_label}}.'),
    figure('Your code', '{{bonus_code}}', 'Good until {{code_valid_until}}.'),
    button('Get my quote', '@estimator'),
  ],
};

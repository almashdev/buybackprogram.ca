import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'rewards_tier_up', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller reaches a higher rewards tier by devices sold in two years.', timing: 'Daily job',
  subject: 'You reached {{tier_label}} at BuyBack Program',
  preheader: 'Thank you for selling with us.',
  body: [
    hero('Rewards', '{{first_name}}, you are now {{tier_label}}', 'Thank you for every device you sold us.'),
    p('{{perk_text}}'),
    button('See my rewards', '@account_rewards'),
  ],
};

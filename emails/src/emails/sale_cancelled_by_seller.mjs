import { hero, p, button, small, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'sale_cancelled_by_seller', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A seller cancels an accepted sale before the device arrives.', timing: 'At once',
  subject: 'You cancelled sale {{sale_code}}',
  preheader: 'Nothing more is needed from you.',
  body: [
    hero('Sale cancelled', 'Your sale is cancelled', 'Sale {{sale_code}}: you keep your {{device_name}}.'),
    p('Nothing more is needed. If we sent you a prepaid label, please do not use it. Did you already send the device? Reply to this email right away so we can look out for it.'),
    when('dropoff_cancelled', [small('Your drop-off on {{dropoff_time}} is cancelled. The attached file takes it out of your calendar.')]),
    button('Get a new quote', '@estimator'),
    small('Did you not cancel this? Reply to this email.'),
  ],
};

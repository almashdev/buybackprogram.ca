import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_academy_nudge', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A staff member\'s academy path is not finished and nothing moved for a day or more.', timing: 'Days 1, 2 and 4 without progress',
  subject: 'Your academy: {{sections_left}} sections to go',
  preheader: 'Pick up where you left off.',
  body: [
    hero('Academy', 'Pick up where you left off', 'Hi {{first_name}}, you have {{sections_left}} academy sections to go.'),
    p('Each section is a few short lessons and a quiz. Finish the path to unlock everything your role does.'),
    button('Open the academy', '@staff_academy'),
  ],
};

import { hero, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_texts_not_sending', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The shared line refused a text for lack of credits: texts pause and sellers get emails instead.', timing: 'Once a day at most',
  subject: 'Texts are paused: sellers get emails instead',
  preheader: 'The line said: {{reason}}.',
  body: [
    hero('Texts', 'Texts are paused', 'The shared line refused a text: {{reason}}.'),
    p('Nothing is lost. Every text that cannot go is emailed to the seller instead, and a text that waits too long is dropped so nothing arrives late.'),
    p('One text tries the line again every {{retry_minutes}} minutes; the first that goes ends the pause. Add text credits on the shared line to end it now.'),
    button('Open settings', '@admin_settings'),
  ],
};

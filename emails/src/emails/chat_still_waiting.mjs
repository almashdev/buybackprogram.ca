import { hero, notice, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'chat_still_waiting', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A chat waits half an hour for a person and the visitor left an email address.', timing: 'Once for each wait, after the minutes set in Settings',
  subject: 'We still have your question',
  preheader: 'A person on our team answers it. You can close the page.',
  body: [
    hero('Live chat', 'Sorry for the wait', 'We still have your question. A person on our team replies {{reply_time}}.'),
    notice('info', 'What you asked', '{{question}}'),
    button('Open the site', '@home'),
    small('You can close the page: our answer comes to this address. Anything to add? Reply to this email.'),
  ],
};

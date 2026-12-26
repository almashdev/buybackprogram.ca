import { hero, notice, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'chat_reply', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff answer a chat after the visitor left the page and left an email address.', timing: 'At once, one in ten minutes for each chat',
  subject: 'A reply to your chat with BuyBack Program',
  preheader: 'We answered the message you left in the chat.',
  body: [
    hero('Live chat', 'We answered your chat', 'You left before we could answer. Here is our reply.'),
    notice('info', 'Our reply', '{{message}}'),
    button('Open the site', '@home'),
    small('Reply to this email, or open the site in the same browser to go on in the chat.'),
  ],
};

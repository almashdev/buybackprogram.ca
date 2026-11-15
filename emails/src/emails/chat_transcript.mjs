import { hero, each, p, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'chat_transcript', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'A chat closes and the visitor left an email address in it.', timing: 'When the chat closes',
  subject: 'Your chat with BuyBack Program',
  preheader: 'A copy of what was said, for your records.',
  body: [
    hero('Live chat', 'A copy of your chat', 'Reply to this email to carry on the conversation.'),
    each('lines', p('{{who}}: {{text}}')),
    button('Get my quote', '@estimator'),
    small('Prices in a chat come from our price table on the day. Your quote holds the price once you request it.'),
  ],
};

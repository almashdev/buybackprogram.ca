import { hero, facts, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_chat_waiting', audience: 'staff_sales', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A chat needs a person: no table price, a question the FAQ does not cover, or the visitor asked for one.', timing: 'At once',
  subject: 'A chat is waiting for a person',
  preheader: '{{first_line}}',
  body: [
    hero('Live chat', 'A visitor is waiting', 'The assistant passed this chat to a person.'),
    facts(['First message', '{{first_line}}'], ['Why', '{{why}}']),
    button('Open the chat', '@staff_chat'),
  ],
};

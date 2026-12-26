import { hero, facts, button, small } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'document_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'Staff remind a signer.', timing: 'Once a day at most',
  subject: 'Reminder: please sign {{document_number}}',
  preheader: '{{document_title}} waits for you until {{sign_by}}.',
  footer: 'You are receiving this because BuyBack Program sent you a document to sign.',
  body: [
    hero('To sign', 'Your document is still waiting', 'Hi {{first_name}}, this document still needs your signature.'),
    facts(['Document', '{{document_title}}'], ['Number', '{{document_number}}'], ['Sign by', '{{sign_by}}']),
    button('Read and sign', '{{sign_url}}'),
    small('This link is private to you. Not the right person? Reply to this email.'),
  ],
};

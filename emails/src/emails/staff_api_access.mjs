import { hero, facts, p, button } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_api_access', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'Someone makes an API key or connects an assistant.', timing: 'At once',
  subject: 'New connection: {{key_label}}',
  preheader: '{{staff_first_name}} connected {{key_label}}, {{scope_label}}.',
  body: [
    hero('Security', 'Something new can act for {{staff_first_name}}', 'It has the same access as their role, and every change it makes is previewed first.'),
    facts(['Name', '{{key_label}}'], ['Person', '{{staff_first_name}}'], ['It may', '{{scope_label}}']),
    p('Expected? Nothing to do. Not expected? Turn it off on the API page; it stops at once.'),
    button('Open API and connector', '@admin_api'),
  ],
};

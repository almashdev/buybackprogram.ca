import { hero, facts, button, small, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'invoice_reminder', audience: 'seller', category: 'transactional', from: FROM.sales, digest: false,
  trigger: 'An invoice is not paid some days (setting) before or after its due date.', timing: 'Once before the due date, then every few days (setting) after it, up to a limit',
  subject: '{{#if late}}Late: invoice{{else}}Reminder: invoice{{/if}} {{invoice_number}}, {{owed}} to pay',
  preheader: '{{#if late}}It was due {{due_on}}.{{else}}It is due {{due_on}}.{{/if}}',
  footer: 'You are receiving this because {{from_name}} sent you an invoice.',
  body: [
    hero('Invoice', '{{#if late}}This invoice is late{{else}}This invoice is due soon{{/if}}', 'Hi {{first_name}}, {{#if late}}invoice {{invoice_number}} was due {{due_on}}, and we have not seen the full amount yet.{{else}}a short reminder that invoice {{invoice_number}} is due {{due_on}}.{{/if}}'),
    facts(['Invoice', '{{invoice_number}}'], ['To pay', '{{owed}}'], ['Due', '{{due_on}}']),
    when('etransfer', [facts(['Interac e-Transfer to', '{{etransfer}}'], ['Write in the message', '{{invoice_number}}'])]),
    button('See the invoice', '@invoice'),
    small('Did you pay in the last days? Then thank you, and there is nothing to do. Is something wrong with it? Reply to this email.'),
  ],
};

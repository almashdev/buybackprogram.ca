import { hero, button, facts, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_payout_run', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The weekly payout run is collected, waits for approval, is approved, or a payment drops out of it.', timing: 'At once',
  subject: '{{#if collected}}Payout run to check: {{amount}} in all{{/if}}{{#if to_approve}}Approve the payout run: {{amount}}{{/if}}{{#if to_pay}}Payout run approved: {{amount}} to send{{/if}}{{#if dropped}}Do not pay {{who}}: dropped out of the payout run{{/if}}',
  preheader: '{{#if collected}}Read each row, leave out what should wait.{{/if}}{{#if to_approve}}Another person prepared it. One approval for the whole run.{{/if}}{{#if to_pay}}Send each one from the bank, then tick it off.{{/if}}{{#if dropped}}It changed after the approval.{{/if}}',
  body: [
    hero('Payout run', '{{#if collected}}This week\'s run is ready to check{{/if}}{{#if to_approve}}The run waits for your approval{{/if}}{{#if to_pay}}The run is approved{{/if}}{{#if dropped}}A payment dropped out{{/if}}', '{{#if collected}}It holds what is due to sellers, partners and staff. Nothing is sent before an Admin approves it.{{/if}}{{#if to_approve}}Check the rows and the total. A payment that changes after your approval drops out by itself.{{/if}}{{#if to_pay}}Pay each row from the bank and tick it off with its reference. What Airwallex has is ticked off by itself.{{/if}}{{#if dropped}}Do not send this one. If it went out already, tell an Admin now.{{/if}}'),
    when('dropped', [facts(['Payment to', '{{who}}'], ['Amount', '{{row_amount}}'], ['Why', '{{drop_why}}'])]),
    button('Open the payout run', '@staff_payout_run'),
  ],
};

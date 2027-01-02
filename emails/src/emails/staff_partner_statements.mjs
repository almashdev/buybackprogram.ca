import { hero, button, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_partner_statements', audience: 'staff_finance', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'The monthly partner statements are drafted, or Finance checked one and it waits for an Admin.', timing: 'At once',
  subject: '{{#if to_approve}}Approve the statement of {{partner_name}}: {{amount}}{{else}}Partner statements to check for {{month_label}}: {{count}}{{/if}}',
  preheader: '{{#if to_approve}}Finance checked it. The partner is told when you approve.{{else}}Read the lines, then send each one on for approval.{{/if}}',
  body: [
    hero('Partners', '{{#if to_approve}}A partner statement waits for you{{else}}Partner statements to check{{/if}}', '{{#if to_approve}}{{partner_name}}, {{month_label}}: {{amount}} to pay. Another person checked it. Approve it, or send it back.{{else}}Drafted for {{month_label}}: {{count}}. Each shows what the partner earned, what is carried and what waits.{{/if}}'),
    when('to_approve', [button('Open the statement', '@staff_partner_statement')], [button('Open partner statements', '@staff_partner_statements')]),
  ],
};

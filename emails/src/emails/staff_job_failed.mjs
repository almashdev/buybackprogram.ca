import { hero, facts, button, notice } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_job_failed', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A minute-tick job fails.', timing: 'At once, at most once an hour per check',
  subject: 'A scheduled job failed: {{check_name}}',
  preheader: '{{detail}}',
  body: [
    hero('Job failed', 'A scheduled job did not finish', 'The job: {{check_name}}.'),
    notice('alert', 'What happened', '{{detail}}'),
    facts(['Since', '{{since}}'], ['Check', '{{check_code}}']),
    button('Open site health', '@staff_health'),
  ],
};

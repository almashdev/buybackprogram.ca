import { hero, facts, p, button, when } from '../components.mjs';
import { FROM } from '../brand.mjs';
export default {
  code: 'staff_usage_alert', audience: 'staff_admin', category: 'transactional', from: FROM.notices, digest: false,
  trigger: 'A service reaches its warning share or its limit for the day (usage guard). Once a day for each.', timing: 'At once',
  subject: 'Usage: {{service_label}} at {{pct}}% today',
  preheader: '{{used_text}} of {{limit_text}} so far today.',
  body: [
    hero('Usage guard', '{{service_label}} is at {{pct}}% of today\'s limit', '{{what_happens}}'),
    facts(['Used today', '{{used_text}}'], ['Daily limit', '{{limit_text}}']),
    when('has_money', p('Cost so far today: about {{money_text}}.')),
    when('at_limit', p('The limit resets at midnight Toronto time. Raise it on the usage page if today is a busy day.'), p('No action is needed yet. You get one more email if it reaches the limit.')),
    button('Open usage', '@admin_usage'),
  ],
};

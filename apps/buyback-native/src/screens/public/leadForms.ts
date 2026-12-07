import type { FormField } from './pub';
// The sell and ask-us forms the estimator opens (the same fields as the server's leadForm in src/features/mobile/modules/public-doc.ts).
const HEARD = ['Google search', 'A friend or family member', 'Social media', 'An ad', 'I sold to you before', 'Other'];
export function leadFormFor(kind: 'sell' | 'ask_us', dropoff = false) {
  const f: FormField[] = [{ name: 'name', label: 'Your name', kind: 'text', required: true }, { name: 'email', label: 'Email address', kind: 'email' }, { name: 'phone', label: 'Phone number', kind: 'phone' },
    { name: 'model_name', label: 'Device model', kind: 'text', required: true, hint: 'For example iPhone 13 Pro, 256GB' }];
  if (kind === 'sell') { f.push({ name: 'bonus_code', label: 'Bonus code (optional)', kind: 'text' }, { name: 'route', label: 'How will you send it?', kind: 'pick', options: [{ value: 'mail', label: 'Mail it in (prepaid label)' }, ...(dropoff ? [{ value: 'dropoff', label: 'Drop it off' }] : [])] }); }
  f.push({ name: 'heard_from', label: 'How did you hear about us?', kind: 'pick', options: [{ value: '', label: 'Choose one (optional)' }, ...HEARD.map((x) => ({ value: x, label: x }))] },
    { name: 'message', label: 'Anything we should know? (optional)', kind: 'long' },
    { name: 'consent_marketing', label: 'Send me BuyBack Program offers and price updates by email. You can unsubscribe in one click at any time.', kind: 'pick', options: [{ value: '', label: 'No thanks' }, { value: 'on', label: 'Yes, send me offers' }] });
  return { id: kind, fields: f, submit: kind === 'sell' ? 'Send my sell request' : 'Send', done: 'Thank you. We have it.\nA confirmation is on its way to your email. A person replies soon.' };
}

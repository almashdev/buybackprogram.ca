import type { FormField } from './pub';
// The forms the estimator opens with its device list (the fields of the server's leadForm in src/features/mobile/modules/public-doc.ts;
// the devices come from the list, so nobody types them again).
const HEARD = ['Google search', 'A friend or family member', 'Social media', 'An ad', 'I sold to you before', 'Other'];
export function leadFormFor(kind: 'sell' | 'ask_us' | 'bulk', dropoff = false) {
  const f: FormField[] = [{ name: 'name', label: 'Your name', kind: 'text', required: true }, { name: 'email', label: 'Email address', kind: 'email' }, { name: 'phone', label: 'Phone number', kind: 'phone' }];
  if (kind === 'bulk') f.splice(1, 0, { name: 'company', label: 'Company name', kind: 'text', required: true });
  if (kind === 'sell') { f.push({ name: 'bonus_code', label: 'Bonus code (optional)', kind: 'text' }, { name: 'route', label: 'How will you send it?', kind: 'pick', options: [{ value: 'mail', label: 'Mail it in (prepaid label)' }, ...(dropoff ? [{ value: 'dropoff', label: 'Drop it off' }] : [])] }); }
  f.push({ name: 'heard_from', label: 'How did you hear about us?', kind: 'pick', options: [{ value: '', label: 'Choose one (optional)' }, ...HEARD.map((x) => ({ value: x, label: x }))] },
    { name: 'message', label: 'Anything we should know? (optional)', kind: 'long' },
    { name: 'consent_marketing', label: 'Send me BuyBack Program offers and price updates by email. You can unsubscribe in one click at any time.', kind: 'pick', options: [{ value: '', label: 'No thanks' }, { value: 'on', label: 'Yes, send me offers' }] });
  return { id: kind, fields: f, submit: kind === 'sell' ? 'Send my sell request' : kind === 'bulk' ? 'Request a bulk quote' : 'Send', done: 'Thank you. We have it.\nA confirmation is on its way to your email. A person replies soon.' };
}

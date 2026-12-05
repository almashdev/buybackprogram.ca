import 'server-only';

// Reading how ready a lead is from what they wrote. the server's own model (local.ts) is asked for
// four fields; otherwise (CI, local, no model) plain rules read the same four. Never a price, never a name.
import { askLocal, llmReady } from './local';
import { intentRules, type Intent } from '@/lib/intent-rules';
export { intentRules, type Intent };

const SCHEMA = { type: 'object', required: ['readiness', 'deadline', 'devices', 'summary'], properties: { readiness: { type: 'string', enum: ['ready', 'comparing', 'question', 'unclear'] },
  deadline: { type: 'boolean' }, devices: { type: 'number' }, summary: { type: 'string' } } };
export async function readIntent(message: string, _model?: string): Promise<Intent> {
  if (!llmReady()) return intentRules(message);
  const a = await askLocal<Partial<Intent>>('Read a message sent to a business that buys used phones, tablets and laptops. readiness is ready, comparing, question or unclear. deadline is true when the sender names a date. devices is how many devices. summary is under 12 words, no names, no prices.', message.slice(0, 1500), SCHEMA, 120);
  const o = a.value;
  return { readiness: (['ready', 'comparing', 'question', 'unclear'] as const).includes(o.readiness as Intent['readiness']) ? (o.readiness as Intent['readiness']) : 'unclear', deadline: o.deadline === true,
    devices: Math.max(1, Math.min(Number(o.devices) || 1, 10000)), summary: String(o.summary ?? '').slice(0, 120), source: 'ai', inTokens: a.inTokens, outTokens: a.outTokens, microCents: 0 };
}

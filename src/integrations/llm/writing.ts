import 'server-only';

// Writing jobs for the model: a plainer guide section, and a model page opening in French. Both only with
// the server's own model set up (local.ts); otherwise there is no draft (the guide stays as it is, the French page uses its
// template sentences). Admin approves every result before it is shown.
import { askText, llmReady } from './local';
export interface Written { text: string | null; inTokens: number; outTokens: number; microCents: number }
async function ask(_model: string, system: string, user: string, maxTokens: number): Promise<Written> {
  if (!llmReady()) return { text: null, inTokens: 0, outTokens: 0, microCents: 0 };
  const a = await askText(system, user, maxTokens);
  return { text: a.value || null, inTokens: a.inTokens, outTokens: a.outTokens, microCents: 0 };
}
export const rewriteGuide = (title: string, md: string, note: string | null, model: string) => ask(model,
  'You edit a staff user guide for a Canadian business that buys used devices. Rewrite the section in plain words and short sentences, positive wording, keeping every fact, step, button label, number and link exactly. Keep the markdown structure. Never use a long dash. Answer with the markdown only.',
  `Section: ${title}\n${note ? `Request: ${note}\n` : ''}\n${md.slice(0, 20000)}`, 4000);
export const frenchIntro = (name: string, intro: string, model: string) => ask(model,
  'Translate into Canadian French for a page of a business that buys used devices. Keep every price and number exactly as written, keep the model name in English, plain and positive. Never use a long dash. Answer with the translation only.',
  `${name}\n${intro}`, 400);

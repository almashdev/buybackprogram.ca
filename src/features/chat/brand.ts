import { amountsIn, percentsIn, type BrandChat } from '@almash/kit/chat';
import type { Faq } from '@/integrations/llm/fake';
import type { SiteFacts } from '@/server/site';
import { chatFaqs } from './topics.ts';
import { faqPage, howItWorks, whyUs } from '../home/content';

// What this business says about itself, for the website's AI (REQ-142, server/site-ai.ts). It says only what stands here.
// `known`: what our team tells sellers, one list for the agents and this assistant (0192)
export function buybackChat(s: SiteFacts, known: BrandChat['known'], more: Faq[] = []): BrandChat {
  const facts = [
    ...howItWorks(s).map((x) => `${x.title}: ${x.text}`),
    ...whyUs(s).map((x) => `${x.title}: ${x.text}`),
    ...faqPage(s).map((x) => `Q: ${x.question} A: ${x.answer}`),
    ...more.map((x) => `Q: ${x.q} A: ${x.a}`),
    'The price of a device: never state one. The estimator on the home page shows it.'
  ].join('\n');
  return { brand: 'BuyBack Program', about: 'the assistant in the live chat of buybackprogram.ca, a business in Canada that buys used phones, tablets and laptops.', facts: () => facts, known,
    allowed: () => ({ cents: amountsIn(facts), percents: percentsIn(facts) }), faqs: chatFaqs(s), tools: {}, lead: async () => ({ ok: false }) };
}

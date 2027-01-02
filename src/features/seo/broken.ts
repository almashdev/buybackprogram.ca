import type { Catalogue, SiteFacts } from '@/server/site';
import { faqAnswer } from '../home/content.ts';
import { deviceGroups, type ModelGroup } from '../models/groups.ts';

// /sell-broken: the page for a broken or cracked device (docs/seo/keywords.md gap 5). Words for the website (BrokenPage.tsx)
// and the phone app (public-build.ts). The grade comes from the grading table, the answers from the FAQ, never a second wording.
export const BROKEN = {
  path: '/sell-broken',
  title: 'Sell a Broken or Cracked Phone, Tablet or Laptop',
  h1: 'Sell a broken or cracked device',
  lead: 'A cracked or faulty phone, tablet or laptop still has a price. Pick your model, mail it with a prepaid label and get paid.',
  description: 'Sell a broken or cracked phone, tablet or laptop in Canada: what counts as broken, what we cannot buy, and the price for your model.'
};
export const brokenGrade = (cat: Pick<Catalogue, 'conditions'>) => cat.conditions.find((c) => c.id === 'broken') ?? null;
/** Every model, linked, with no price beside it: a list price here would be the best condition's, not the broken one's. */
export const brokenGroups = (cat: Catalogue): ModelGroup[] => deviceGroups(cat).map((g) => ({ ...g, models: g.models.map(({ name, href }) => ({ name, href })) }));
export const brokenFaq = (s: SiteFacts): Array<{ question: string; answer: string }> => [
  { question: 'Do you buy a broken or cracked device?', answer: faqAnswer(s, 'damaged') },
  { question: 'Do you buy a carrier locked phone?', answer: faqAnswer(s, 'locked') },
  { question: 'Do I need to remove my accounts first?', answer: faqAnswer(s, 'accounts') },
  { question: 'Do you buy a blacklisted, lost or stolen phone?', answer: faqAnswer(s, 'blacklist') },
  { question: 'What if the device is not in the condition I chose?', answer: faqAnswer(s, 'differs') }
];

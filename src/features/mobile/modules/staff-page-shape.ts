import { planLines, planMoney, planNotice, type PlanData } from '@almash/kit/plans/model';
import { lastDayPlan, PRO_NOTE, WORDS } from '../../staff-pages/model.ts';

// The pure parts of the app's own-page screen (staff-page.ts). Unit tested.
export interface PlanCardLite { name: string; price: string; mine: boolean; lines: Array<{ text: string; has: boolean }> }
/** Free and Pro as cards without a button: nothing is sold here. */
export function planCards(d: PlanData): { note: string; cards: PlanCardLite[] } {
  return { note: planNotice(lastDayPlan(d))?.text ?? PRO_NOTE, cards: d.plans.filter((p) => p.active || p.key === d.current).map((p) => ({ name: p.name, price: `${planMoney(p.price_cents, d.currency)} a ${p.period}`, mine: p.key === d.current, lines: planLines(p, d.plans, WORDS) })) };
}
/** The fields of a save as the database takes them; its own checks give the refusals. */
export function pageDraft(b: Record<string, unknown>): { name: string; handle: string; headline: string; bio: string; items: string[] } {
  const s = (k: string, n: number) => (typeof b[k] === 'string' ? (b[k] as string).slice(0, n) : '');
  return { name: s('name', 200), handle: s('handle', 60), headline: s('headline', 400), bio: s('bio', 4000), items: Array.isArray(b.items) ? b.items.filter((x): x is string => typeof x === 'string').slice(0, 300) : [] };
}

// Plain rules that read how ready a lead is from what they wrote (used without a model, and as the fallback).
export interface Intent { readiness: 'ready' | 'comparing' | 'question' | 'unclear'; deadline: boolean; devices: number; summary: string; source: 'ai' | 'rules'; inTokens: number; outTokens: number; microCents: number }
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12 };

export function intentRules(message: string): Intent {
  const t = ` ${message.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ')} `;
  const n = /\b(\d{1,5})\s+(?:[a-z]+\s)?(?:phones?|iphones?|ipads?|tablets?|laptops?|macbooks?|devices?|units?|computers?|chromebooks?)\b/.exec(t)?.[1] ?? Object.entries(WORDS).find(([w]) => new RegExp(` ${w} (?:[a-z]+ )?(?:phones?|ipads?|tablets?|laptops?|devices?)`).test(t))?.[1];
  const devices = Math.max(1, Math.min(Number(n ?? 1), 10000));
  const deadline = / (today|tomorrow|this week|end of (the )?month|asap|urgent|before|by friday|by monday|moving|deadline) /.test(t);
  const readiness = / (sell|selling|ready|accept|ship|send it|drop off|pick up|pickup|how do i|want to) /.test(t) ? 'ready' : / (compare|comparing|best price|other offers|trade in|worth|price) /.test(t) ? 'comparing' : t.includes('?') || / (do you|can you|is it|what) /.test(t) ? 'question' : 'unclear';
  return { readiness, deadline, devices, summary: `${readiness}${deadline ? ', has a deadline' : ''}${devices > 1 ? `, ${devices} devices` : ''}`, source: 'rules', inTokens: 0, outTokens: 0, microCents: 0 };
}


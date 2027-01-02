// The emails and texts a person chooses (0181): the words and the form, shared by the account page, the staff page, the investor
// portal, the signed page of an email and the app. No server import. The database decides what may be switched off.
export interface Choice { code: string; label: string; help: string; always: boolean; email: boolean | null; text: boolean | null; stop: string | null }
export type Audience = 'seller' | 'shop' | 'investor' | 'staff';
export interface Choices { to: string; groups: Array<{ audience: Audience; rows: Choice[] }> }
export type Picked = Record<string, { email?: boolean; text?: boolean }>;

export const TITLE = 'Choose your emails and texts';
export const ALWAYS_TITLE = 'These always come';
export const ALWAYS_WORDS: Record<Audience, string> = {
  seller: 'They are about security, the law, a sale or money, so they cannot be switched off.', shop: 'They are about money or the law, so they cannot be switched off.',
  investor: 'They are about your sign-in or the law, so they cannot be switched off.', staff: 'They are about security, the law, a sale or money, so they cannot be switched off.' };
/** The heading of each part, where one address is more than one person to us. */
export const PART: Record<Audience, string> = { seller: 'When you sell to us', shop: 'The shop', investor: 'Investor portal', staff: 'Staff' };
export const SAVED = 'Saved.';
const CHANNELS = ['email', 'text'] as const;
export const chosen = (rows: Choice[]): Choice[] => rows.filter((r) => !r.always);
export const fixed = (rows: Choice[]): Choice[] => rows.filter((r) => r.always);
/** The switches of one row: the channels this kind has, and none where something outside the page holds it off. */
export const switches = (r: Choice): Array<{ key: string; channel: 'email' | 'text'; word: string; on: boolean }> => (r.always || r.stop ? [] : CHANNELS.filter((c) => r[c] !== null).map((c) => ({ key: `${r.code}.${c}`, channel: c, word: c === 'email' ? 'Email' : 'Text', on: r[c] === true })));

const KEY = /^([a-z][a-z_]{2,30})\.(email|text)$/;
/** The answers of the form. A browser does not send an empty box, so every switch the page showed names itself in "shown", with
 *  what it was. Only what the person changed is an answer: a page opened before an unsubscribe never switches the rest on again. */
export function readForm(f: FormData): Picked {
  const out: Picked = {};
  for (const k of f.getAll('shown').map(String).slice(0, 80)) { const [key = '', was] = k.split('='), m = KEY.exec(key), on = f.get(key) === 'on'; if (m && on !== (was === '1')) (out[m[1]!] ??= {})[m[2] as 'email' | 'text'] = on; }
  return out;
}
/** The same answers from the app, as JSON; null when they are not understood. */
export function readPicked(b: unknown): Picked | null {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const out: Picked = {};
  for (const [code, v] of Object.entries(b).slice(0, 40)) for (const [ch, on] of Object.entries(v && typeof v === 'object' ? v : { '': null })) {
    if (!KEY.test(`${code}.${ch}`) || typeof on !== 'boolean') return null;
    (out[code] ??= {})[ch as 'email' | 'text'] = on;
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** What a switch says in "shown": its name and how it stood. */
export const shown = (s: { key: string; on: boolean }): string => `${s.key}=${s.on ? 1 : 0}`;
/** The signed page of an email: plain HTML with no script, so it works in any mail app's browser. */
export function plainForm(d: Choices, button: string, said = ''): string {
  const many = d.groups.length > 1;
  const li = (inner: string) => `<li style="border-top:1px solid #33425a;padding:.8rem 0">${inner}</li>`;
  const words = (r: Choice) => `<b>${esc(r.label)}</b><br><small style="opacity:.8">${esc(r.help)}</small>`;
  const ul = (rows: string[]) => `<ul style="list-style:none;padding:0;margin:.5rem 0 1.5rem;text-align:left">${rows.join('')}</ul>`;
  const box = (r: Choice) => switches(r).map((s) => `<label style="display:inline-flex;align-items:center;gap:.5rem;min-height:2.75rem;margin-right:1.5rem"><input type="hidden" name="shown" value="${shown(s)}"><input type="checkbox" name="${s.key}" aria-label="${esc(r.label)}, ${s.word.toLowerCase()}"${s.on ? ' checked' : ''} style="width:1.25rem;height:1.25rem">${s.word}</label>`).join('');
  return `<p style="opacity:.8">For ${esc(d.to)}</p>${said ? `<p role="status" style="background:#14532d;border-radius:8px;padding:.7rem 1rem">${esc(said)}</p>` : ''}<form method="post">${d.groups.map((g) => `${many ? `<h2 style="font-size:1.15rem;margin:1.5rem 0 0;text-align:left">${PART[g.audience]}</h2>` : ''}${ul(chosen(g.rows).map((r) => li(`${words(r)}<div>${r.stop ? `<small style="color:#FCD34D">Off. ${esc(r.stop)}</small>` : box(r)}</div>`)))}`).join('')}<button style="${button}">Save my choices</button></form>${d.groups.map((g) => (fixed(g.rows).length ? `<h2 style="font-size:1.15rem;margin:2rem 0 0;text-align:left">${ALWAYS_TITLE}${many ? `: ${PART[g.audience].toLowerCase()}` : ''}</h2><p style="text-align:left;margin:.3rem 0"><small style="opacity:.8">${ALWAYS_WORDS[g.audience]}</small></p>${ul(fixed(g.rows).map((r) => li(words(r))))}` : '')).join('')}`;
}

/** The link to the choices in the footer of an email the kit drew (the investor portal's). */
export function withLink<T extends { html?: unknown; text?: unknown }>(m: T, url: string): T {
  const end = '</td></tr>\n</table></td></tr></table></body></html>';
  if (typeof m.html !== 'string' || typeof m.text !== 'string' || !m.html.endsWith(end)) return m;
  return { ...m, html: `${m.html.slice(0, -end.length)}<br><a href="${esc(url)}" style="color:#6b7280">Choose which emails you get</a>${end}`, text: `${m.text}Choose which emails you get: ${url}\n` };
}

/** The page as the app draws it: switches, and what always comes. */
export function appChoices(d: Choices) {
  const rows = d.groups[0]?.rows ?? [], audience = d.groups[0]?.audience ?? 'seller';
  return { to: d.to, choose: chosen(rows).map((r) => ({ code: r.code, label: r.label, help: r.help, stop: r.stop, switches: switches(r).map(({ channel, word, on }) => ({ channel, word, on })) })),
    always_title: ALWAYS_TITLE, always_words: ALWAYS_WORDS[audience], always: fixed(rows).map((r) => ({ label: r.label, help: r.help })) };
}

/** One kind as an Admin reads it in Settings: who gets it, the rule, and how many people switched it off. */
export interface ChoiceAdmin { code: string; label: string; help: string; audience: Audience[]; rule: 'always' | 'choose' | 'consent'; channels: string[]; emails: string[]; email_off: number; text_off: number }
const WHO: Record<Audience, string> = { seller: 'Sellers', shop: 'Shop', investor: 'Investors', staff: 'Staff' };
export const whoGets = (r: ChoiceAdmin): string => r.audience.map((a) => WHO[a]).join(', ');
export const ruleWords = (r: ChoiceAdmin): string => (r.rule === 'always' ? 'Always comes' : r.rule === 'consent' ? 'Only with consent' : 'The person chooses');
export const offWords = (r: ChoiceAdmin): string => (r.rule === 'always' ? '' : [`${r.email_off} by email`, r.channels.includes('text') ? `${r.text_off} by text` : ''].filter(Boolean).join(', '));
export const ADMIN_TITLE = 'What people may switch off';
export const ADMIN_WORDS = 'Each person chooses on their own account page, or from the link in the footer of every email. What always comes cannot be switched off: the database refuses it.';

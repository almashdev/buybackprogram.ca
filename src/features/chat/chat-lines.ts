// What the live chat says first on a public page, up to four lines in a visit (platform REQ-145). Each line stands on its own and promises no
// price and no day of payment. Pages with nothing to ask about, and the French pages, stay silent.
const QUIET = /^\/(fr|careers|privacy|terms|cancellation|price-alerts|own-page|events|offer|p)(\/|$)/;
const ALL = ['Write the model, the storage and the condition here, and we tell you what we pay today.', 'Ask how the mailing label and the inspection work. Common questions get an answer right away.', 'Leave your email in the chat and the answer reaches you there too.'];
const LINES: [RegExp, string[]][] = [
  [/^\/business(\/|$)/, ['Tell us how many devices you have and which kinds, and we say how a business sale works.', 'Ask how pickup works for a larger number of devices.']],
  [/^\/(buy|devices)(\/|$)/, ['Ask what a condition means, or which model fits what you need.']],
  [/^\/(sell|sell-[a-z-]+|cash-for|trade-in|worth|in)(\/|$)/, ['Is your device cracked, locked or hard to name? Describe it here and we help you.']],
  [/^\/how-it-works(\/|$)/, ['Ask what happens to your data, or what to do before you send a device.']],
  [/^\/(faq|guides|blog|notes|compare)(\/|$)/, ['If your question is not on this page, write it here.']],
  [/^\/contact(\/|$)/, ['You can write to us here instead of the form.']],
];
export const chatLines = (path: string): readonly string[] | null => (QUIET.test(path) ? null : [...(LINES.find(([re]) => re.test(path))?.[1] ?? []), ...ALL].slice(0, 4));

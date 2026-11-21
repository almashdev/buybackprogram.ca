// BuyBack's design tokens for the app, the same values as the site's globals.css (navy and amber, motion 120, 200 and
// 240 ms with ease-in-out, alpha borders, 44 pt targets). Dark mode shows depth with lighter surfaces.
export const light = { ink: '#0F1B2D', ink2: '#1A2E4A', bg: '#FAFAFA', card: '#FFFFFF', surface: '#F1F3F6', text: '#0F1B2D', text2: '#4B5563', line: 'rgba(15,27,45,0.13)', amber: '#F59E0B', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D', onInk: '#FFFFFF' };
export const dark: typeof light = { ink: '#F59E0B', ink2: '#FCD34D', bg: '#0A121E', card: '#111F33', surface: '#182A44', text: '#ECF0F5', text2: '#A9B5C4', line: 'rgba(236,240,245,0.14)', amber: '#F59E0B', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80', onInk: '#0F1B2D' };
export type Colors = typeof light;
export const motion = { t1: 120, t2: 200, t3: 240, stagger: 40 } as const;
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 } as const;
export const radius = { outer: 16, pad: 6, get inner() { return this.outer - this.pad; } };
export const HIT = 44;
/** Text sizes; inputs are 16 or more so iOS never zooms. */
export const type = { small: 13, body: 16, input: 16, h2: 20, h1: 26 } as const;

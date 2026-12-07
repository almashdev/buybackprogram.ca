// BuyBack's design tokens for the app, the same values as the site's globals.css (navy and amber, alpha borders, 44 pt targets).
// The kit's ThemeProvider owns motion, spacing, type and reduced motion; this file only passes the brand colours.
import type { BrandTheme } from '@almash/kit/native-app/theme';
export { space, radius, motion, HIT, type } from '@almash/kit/native-app/theme';

const light = { ink: '#0F1B2D', ink2: '#1A2E4A', bg: '#FAFAFA', card: '#FFFFFF', surface: '#F1F3F6', text: '#0F1B2D', text2: '#4B5563', line: 'rgba(15,27,45,0.13)', accent: '#F59E0B', accentInk: '#8A4B00', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D', onInk: '#FFFFFF' };
const dark: typeof light = { ink: '#F59E0B', ink2: '#FCD34D', bg: '#0A121E', card: '#111F33', surface: '#182A44', text: '#ECF0F5', text2: '#A9B5C4', line: 'rgba(236,240,245,0.14)', accent: '#F59E0B', accentInk: '#FCD34D', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80', onInk: '#0F1B2D' };
export const BRAND: BrandTheme = { name: 'BuyBack', light, dark };

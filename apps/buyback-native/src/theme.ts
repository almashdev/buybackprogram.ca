// BuyBack's design tokens for the app, the same values as the site's globals.css (navy and amber, alpha borders, 44 pt targets).
// The kit's ThemeProvider owns motion, spacing, type and reduced motion; this file only passes the brand colours.
import type { BrandTheme } from '@almash/kit/native-app/theme';
import { brand, dark, light } from './brand';
export { space, radius, motion, HIT, type } from '@almash/kit/native-app/theme';

/** Text and marks on amber: navy in light and in dark. */
export const ON_ACCENT = light.ink;
/** A light amber wash behind a chosen option or the person's own message. */
export const TINT = 'rgba(245,158,11,0.12)';
/** The chosen part of a segmented control in dark mode, one step above its track. */
export const SEGMENT_DARK = '#24395A';
/** The navy panels (hero, quote, call to action): the dark colours in both modes. In dark mode the panel is one step lighter than the page, so its edge shows. */
export const PANEL: BrandTheme = { name: 'BuyBack', light: { ...dark, bg: '#0F1B2D' }, dark: { ...dark, bg: '#182A44' } };
export const BRAND: BrandTheme = brand;

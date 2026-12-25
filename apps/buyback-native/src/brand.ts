// The brand's colours as plain data. The widget reads this file too (src/widgets/look.ts), and the script that draws its first look reads
// files, never packages: import nothing here. The site's copy for the card it starts itself is in src/features/mobile/glance-view.ts.
export const light = { ink: '#0F1B2D', ink2: '#1A2E4A', bg: '#FAFAFA', card: '#FFFFFF', surface: '#F1F3F6', text: '#0F1B2D', text2: '#4B5563', line: 'rgba(15,27,45,0.13)', accent: '#F59E0B', accentInk: '#8A4B00', ok: '#1E6B4A', warn: '#A14A00', bad: '#A3271D', onInk: '#FFFFFF' };
export const dark: typeof light = { ink: '#F59E0B', ink2: '#FCD34D', bg: '#0A121E', card: '#111F33', surface: '#182A44', text: '#ECF0F5', text2: '#A9B5C4', line: 'rgba(236,240,245,0.14)', accent: '#F59E0B', accentInk: '#FCD34D', ok: '#6FCF9F', warn: '#F0A060', bad: '#F08A80', onInk: '#0F1B2D' };
export const brand = { name: 'BuyBack', light, dark };

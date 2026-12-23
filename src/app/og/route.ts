import { ImageResponse } from 'next/og';
import { ogHandler } from '@almash/kit/seo';

// The share image, drawn from a page title in the brand colours.
export const GET = ogHandler({ ImageResponse, brand: 'BuyBack Program', style: { background: '#0F1B2D', foreground: '#ffffff', accent: '#F59E0B' }, logo: { file: 'brand/buyback-mark.svg', width: 96, height: 96, name: true } });

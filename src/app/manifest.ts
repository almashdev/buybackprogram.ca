import type { MetadataRoute } from 'next';

// The web app manifest: "Add to Home Screen" opens the site like an app, in BuyBack's colours.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BuyBack Program', short_name: 'BuyBack', description: 'Sell your phone, tablet or laptop: an instant quote, a prepaid label and a fast payout.',
    start_url: '/?source=pwa', scope: '/', display: 'standalone', background_color: '#0F1B2D', theme_color: '#0F1B2D', lang: 'en-CA',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }, { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  };
}

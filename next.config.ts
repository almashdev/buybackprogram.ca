import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker.ts';

// Hosting (owner rule, 2026-11-13): the standalone Node server in this business's container on the Almash server,
// behind Caddy. Cloudflare is DNS and proxy only. No Vercel, no Workers. See docs/hosting/README.md.
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];

const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  images: { unoptimized: true },
  transpilePackages: ['@almash/kit'],
  serverExternalPackages: ['postgres'],
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' },
      // the store app's universal links and app links (R2A)
      { source: '/.well-known/apple-app-site-association', destination: '/api/app-links/apple' },
      { source: '/apple-app-site-association', destination: '/api/app-links/apple' },
      { source: '/.well-known/assetlinks.json', destination: '/api/app-links/android' }
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] },
      ...['/staff', '/admin', '/sso', '/app', '/my-request', '/sale', '/account', '/files', '/unsubscribe', '/api', '/internal'].flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  },
  async redirects() {
    return [{ source: '/home', destination: '/', permanent: true }];
  }
};
export default config;

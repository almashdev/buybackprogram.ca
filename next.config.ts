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
  // a PDF to sign, up to 15 MB, passes the proxy whole (REQ-112)
  experimental: { proxyClientMaxBodySize: '16mb' },
  // the world place files and the kit's facts about places are read at run time by the grid pages and sitemaps (almash REQ-071)
  outputFileTracingIncludes: Object.fromEntries(['/offer/[...slug]', '/trade-in/[...slug]', '/cash-for/[...slug]', '/buy/[...slug]', '/in', '/in/[...slug]', '/sitemap.xml', '/sitemaps/[file]', '/buy-sitemaps/[file]'].map((r) => [r, ['./node_modules/@almash/kit/data/world-places/*', './node_modules/@almash/kit/data/place-data/*']])),
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return {
      // a Sales person's page on their own domain (0110): src/proxy.ts names the page in this header, and removes one a visitor sends.
      // Not a rewrite in the proxy: with the inner server on 127.0.0.1 Next.js takes that for another site and asks itself again.
      beforeFiles: [{ source: '/', has: [{ type: 'header', key: 'x-own-page', value: '(?<handle>[a-z0-9-]{3,30})' }], destination: '/own-page/:handle' }],
      afterFiles: [
        { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
        { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' },
        // the store app's universal links and app links (R2A)
        { source: '/.well-known/apple-app-site-association', destination: '/api/app-links/apple' },
        { source: '/apple-app-site-association', destination: '/api/app-links/apple' },
        { source: '/.well-known/assetlinks.json', destination: '/api/app-links/android' }
      ],
      fallback: []
    };
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] },
      ...['/staff', '/staff-restore', '/admin', '/sso', '/app', '/my-request', '/sale', '/invoice', '/certificate', '/sign', '/account', '/files', '/unsubscribe', '/email-choices', '/api', '/internal'].flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      // the files of public/ (icon, brand kit): a day in the browser and at Cloudflare, then served stale while refreshed
      // (ported from CarmaCars release 48 speed; Next.js otherwise sends them with max-age=0)
      ...['/icon.svg', '/apple-icon.png', '/brand/:path*'].map((source) => ({ source, headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=2592000' }] })),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  },
  async redirects() {
    return [{ source: '/home', destination: '/', permanent: true }];
  }
};
export default config;

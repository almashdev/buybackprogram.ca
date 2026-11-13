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
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] },
      ...['/staff', '/admin', '/sso', '/my-request', '/sale', '/account', '/files', '/unsubscribe', '/api', '/internal'].flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  },
  async redirects() {
    return [{ source: '/home', destination: '/', permanent: true }];
  }
};
export default config;

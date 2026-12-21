import path from 'node:path';
import { readFileSync } from 'node:fs';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

// Un seul .env.local à la racine du monorepo pour les 3 apps.
loadEnvConfig(path.resolve(import.meta.dirname, '../..'), process.env.NODE_ENV !== 'production', console, true);

const { version } = JSON.parse(readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')) as { version: string };

const config: NextConfig = {
  // Version jointe aux demandes de support (docs/16_AIDE_SUPPORT.md §4.3).
  env: { NEXT_PUBLIC_APP_VERSION: version },
  transpilePackages: ['@orfesync/db-local', '@orfesync/finance', '@orfesync/metals', '@orfesync/stock', '@orfesync/registry', '@orfesync/consignment', '@orfesync/sync', '@orfesync/auth', '@orfesync/db-server', '@orfesync/help', '@orfesync/import', '@orfesync/site-kit'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  outputFileTracingRoot: path.resolve(import.meta.dirname, '../..'),
  reactStrictMode: true,
  // dev : autorise l'app servie par une autre adresse (ex. Tailscale HTTPS pour l'iPad) — cf. APP_EXTRA_ORIGINS
  allowedDevOrigins: (process.env.APP_EXTRA_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => new URL(s).hostname),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};
export default config;

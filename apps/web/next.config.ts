import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

loadEnvConfig(path.resolve(import.meta.dirname, '../..'), process.env.NODE_ENV !== 'production', console, true);

const config: NextConfig = {
  transpilePackages: ['@orfesync/finance', '@orfesync/help', '@orfesync/db-server', '@orfesync/auth'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  outputFileTracingRoot: path.resolve(import.meta.dirname, '../..'),
  poweredByHeader: false,
  // /essai-gratuit : l'inscription se fait dans l'app (essai sans carte bancaire).
  async redirects() {
    const app = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr';
    return [
      { source: '/essai-gratuit', destination: `${app}/inscription`, permanent: false },
      { source: '/ressources/:rest*', destination: '/blog', permanent: true },
    ];
  },
};
export default config;

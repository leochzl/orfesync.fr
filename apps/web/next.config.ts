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
  // 2026-12-15 : le blog devient /ressources (URLs riches en mots-clés) ; anciennes adresses en 301.
  async redirects() {
    const app = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr';
    return [
      { source: '/essai-gratuit', destination: `${app}/inscription`, permanent: false },
      { source: '/blog/tenir-son-livre-de-police', destination: '/ressources/livre-de-police-bijoutier', permanent: true },
      { source: '/blog/depot-vente-bijouterie-s-organiser', destination: '/ressources/depot-vente-bijoux-boutique', permanent: true },
      { source: '/blog', destination: '/ressources', permanent: true },
      { source: '/blog/:slug*', destination: '/ressources/:slug*', permanent: true },
    ];
  },
};
export default config;

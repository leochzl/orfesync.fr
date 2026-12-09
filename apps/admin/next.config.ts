import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

loadEnvConfig(path.resolve(import.meta.dirname, '../..'), process.env.NODE_ENV !== 'production', console, true);

const config: NextConfig = {
  transpilePackages: ['@orfesync/auth', '@orfesync/db-server'],
  turbopack: { root: path.resolve(import.meta.dirname, '../..') },
  outputFileTracingRoot: path.resolve(import.meta.dirname, '../..'),
  poweredByHeader: false,
  redirects: async () => [
    { source: '/utilisateurs', destination: '/ateliers', permanent: false },
    { source: '/pages', destination: '/publications', permanent: false },
  ],
};
export default config;

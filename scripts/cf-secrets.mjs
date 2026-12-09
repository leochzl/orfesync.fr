#!/usr/bin/env node
// Envoie les secrets d'une app vers son Worker Cloudflare, depuis le .env.local racine.
// Usage : node scripts/cf-secrets.mjs web|app|admin
// Les URL (NEXT_PUBLIC_*, BETTER_AUTH_URL) sont dans wrangler.jsonc > vars, pas ici.
import { readFileSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const KEYS = {
  web: ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'SUPERADMIN_EMAIL', 'RESEND_API_KEY', 'EMAIL_FROM', 'TURNSTILE_SECRET_KEY', 'GOOGLE_SITE_VERIFICATION', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'],
  admin: ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'SUPERADMIN_EMAIL', 'RESEND_API_KEY', 'EMAIL_FROM'],
  app: [
    'DATABASE_URL', 'BETTER_AUTH_SECRET', 'SUPERADMIN_EMAIL', 'RESEND_API_KEY', 'EMAIL_FROM', 'CRON_SECRET', 'AUTH_OPEN_SIGNUP',
    'ENTITLEMENT_PRIVATE_JWK', 'S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY',
    'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT',
    'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_MONTHLY', 'STRIPE_PRICE_YEARLY', 'STRIPE_TAX',
    'DRIVE_TOKEN_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'MICROSOFT_TENANT',
  ],
};

const app = process.argv[2];
if (!KEYS[app]) { console.error('Usage : node scripts/cf-secrets.mjs web|app|admin'); process.exit(1); }

const root = resolve(import.meta.dirname, '..');
const env = {};
for (const line of readFileSync(join(root, '.env.local'), 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  env[m[1]] = v;
}

const out = {};
for (const k of KEYS[app]) if (env[k]) out[k] = env[k];
const skipped = KEYS[app].filter((k) => !env[k]);
console.log(`${app} : ${Object.keys(out).length} secrets → ${Object.keys(out).join(', ')}`);
if (skipped.length) console.log(`(vides, ignorés : ${skipped.join(', ')})`);

const dir = mkdtempSync(join(tmpdir(), 'cf-secrets-'));
const file = join(dir, 'secrets.json');
try {
  writeFileSync(file, JSON.stringify(out), { mode: 0o600 });
  execFileSync('pnpm', ['exec', 'wrangler', 'secret', 'bulk', file], { cwd: join(root, 'apps', app), stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

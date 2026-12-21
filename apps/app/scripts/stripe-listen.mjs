// Dev : relaie les webhooks Stripe (abonnements + comptes connectés) vers l'app locale, avec la clé de .env.local.
// Prérequis : Stripe CLI installée. Le secret affiché est déjà dans STRIPE_WEBHOOK_SECRET et STRIPE_CONNECT_WEBHOOK_SECRET.
import { spawn } from 'node:child_process';
import { config } from 'dotenv';
config({ path: new URL('../../../.env.local', import.meta.url).pathname, quiet: true });
const key = process.env.STRIPE_SECRET_KEY ?? '';
if (!key.startsWith('sk_test')) { console.error('stripe:listen est réservé au mode test (sk_test_…).'); process.exit(1); }
const base = 'localhost:6301/api/stripe';
// La CLI exige la liste des événements : ceux des abonnements (webhook.ts) et des boutiques (connect-webhook).
const events = [
  'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.expired',
  'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted',
  'invoice.paid', 'invoice.payment_failed', 'charge.refunded', 'account.updated',
].join(',');
spawn('stripe', ['listen', '--api-key', key, '--events', events, '--forward-to', `${base}/webhook`, '--forward-connect-to', `${base}/connect-webhook`], { stdio: 'inherit' }).on('exit', (c) => process.exit(c ?? 0));

// Prépare Stripe pour OrfèSync (idempotent) — à lancer en test puis en live :
//   - produit OrfèSync + prix 19 € TTC / mois et 190 € TTC / an (lookup keys orfesync_monthly / orfesync_yearly) ;
//   - portail client propre à OrfèSync (metadata app=orfesync) : carte, factures, changement de formule, résiliation
//     en fin de période — sans toucher au portail par défaut du compte ;
//   - webhook vers <APP_URL>/api/stripe/webhook (option --webhook <url>) : affiche le secret whsec_ à mettre dans
//     STRIPE_WEBHOOK_SECRET (plusieurs secrets séparés par des virgules acceptés : prod + `stripe listen`).
// Usage : pnpm --filter @orfesync/app stripe:setup [-- --webhook https://app.orfesync.fr]
import { config } from 'dotenv';
import Stripe from 'stripe';
config({ path: new URL('../../../.env.local', import.meta.url).pathname, quiet: true });
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const mode = process.env.STRIPE_SECRET_KEY.startsWith('sk_live') ? 'LIVE' : 'TEST';
const site = 'https://orfesync.fr';

let product = (await stripe.products.search({ query: "metadata['app']:'orfesync'" })).data[0];
if (!product) product = await stripe.products.create({ name: 'OrfèSync', description: 'Logiciel d’atelier pour créateurs de bijoux — tout inclus', metadata: { app: 'orfesync' }, tax_code: 'txcd_10103001' });

const want = [
  { lookup_key: 'orfesync_monthly', unit_amount: 900, interval: 'month', nickname: 'Mensuel 9 € TTC' },
  { lookup_key: 'orfesync_yearly', unit_amount: 9000, interval: 'year', nickname: 'Annuel 90 € TTC' },
];
const existing = await stripe.prices.list({ lookup_keys: want.map((w) => w.lookup_key), limit: 10 });
const prices = [];
for (const w of want) {
  let p = existing.data.find((x) => x.lookup_key === w.lookup_key);
  if (p) console.log(`✓ ${w.lookup_key} existe déjà (${p.id})`);
  else {
    p = await stripe.prices.create({ product: product.id, currency: 'eur', unit_amount: w.unit_amount, recurring: { interval: w.interval }, lookup_key: w.lookup_key, nickname: w.nickname, tax_behavior: 'inclusive' });
    console.log(`+ ${w.lookup_key} créé (${p.id})`);
  }
  prices.push(p.id);
}

// Portail client OrfèSync
const portal = {
  business_profile: { headline: 'OrfèSync — votre abonnement', privacy_policy_url: `${site}/confidentialite`, terms_of_service_url: `${site}/cgu` },
  default_return_url: `${process.env.NEXT_PUBLIC_APP_URL?.startsWith('https') ? process.env.NEXT_PUBLIC_APP_URL : 'https://app.orfesync.fr'}/parametres?onglet=abonnement&retour=portail`,
  features: {
    customer_update: { enabled: true, allowed_updates: ['email', 'name', 'address', 'tax_id'] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: 'at_period_end', proration_behavior: 'none', cancellation_reason: { enabled: true, options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'too_complex', 'other'] } },
    subscription_update: { enabled: true, default_allowed_updates: ['price', 'promotion_code'], proration_behavior: 'create_prorations', products: [{ product: product.id, prices }] },
  },
  metadata: { app: 'orfesync' },
};
const configs = await stripe.billingPortal.configurations.list({ limit: 100 });
const mine = configs.data.find((c) => c.metadata?.app === 'orfesync');
const cfg = mine ? await stripe.billingPortal.configurations.update(mine.id, { ...portal, active: true }) : await stripe.billingPortal.configurations.create(portal);
console.log(`${mine ? '✓' : '+'} portail OrfèSync ${cfg.id} (changement de formule, résiliation en fin de période)`);

// Webhook (facultatif)
const i = process.argv.indexOf('--webhook');
if (i > 0 && process.argv[i + 1]) {
  const url = `${process.argv[i + 1].replace(/\/$/, '')}/api/stripe/webhook`;
  const events = ['checkout.session.completed', 'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed'];
  const hooks = await stripe.webhookEndpoints.list({ limit: 100 });
  const hook = hooks.data.find((h) => h.url === url);
  if (hook) {
    await stripe.webhookEndpoints.update(hook.id, { enabled_events: events, disabled: false });
    console.log(`✓ webhook ${url} existe déjà (${hook.id}) — secret visible dans le tableau de bord Stripe`);
  } else {
    const h = await stripe.webhookEndpoints.create({ url, enabled_events: events, description: 'OrfèSync — abonnements', metadata: { app: 'orfesync' } });
    console.log(`+ webhook ${url} créé (${h.id})\n  Secret à ajouter dans STRIPE_WEBHOOK_SECRET : ${h.secret}`);
  }
}
console.log(`Stripe ${mode} prêt — produit ${product.id}`);

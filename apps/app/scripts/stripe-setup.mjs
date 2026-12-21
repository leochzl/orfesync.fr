// Prépare Stripe pour OrfèSync (idempotent) — à lancer en test puis en live :
//   - produit OrfèSync + prix 9 € / 90 € (orfesync_monthly / orfesync_yearly) et offre site 19 € / 190 € (orfesync_site_monthly / orfesync_site_yearly) ;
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

// Deux produits : le portail Stripe exige des intervalles uniques par produit (9 € et 19 € mensuels ne peuvent cohabiter).
const allProducts = (await stripe.products.list({ limit: 100, active: true })).data.filter((p) => p.metadata?.app === 'orfesync');
async function ensureProduct(offer, name, description) {
  const found = allProducts.find((p) => (p.metadata.offer ?? 'app') === offer);
  if (found) return found;
  return stripe.products.create({ name, description, metadata: { app: 'orfesync', offer }, tax_code: 'txcd_10103001' });
}
const product = await ensureProduct('app', 'OrfèSync', 'Logiciel d’atelier pour créateurs de bijoux — tout inclus');
const siteProduct = await ensureProduct('site', 'OrfèSync — Site & boutique', 'Logiciel d’atelier, site internet et boutique en ligne');

const want = [
  { lookup_key: 'orfesync_monthly', unit_amount: 900, interval: 'month', nickname: 'Mensuel 9 € TTC', product },
  { lookup_key: 'orfesync_yearly', unit_amount: 9000, interval: 'year', nickname: 'Annuel 90 € TTC', product },
  // Offre site & boutique (docs/17_SITE_BOUTIQUE.md §2, demandé par Léo le 2026-12-18)
  { lookup_key: 'orfesync_site_monthly', unit_amount: 1900, interval: 'month', nickname: 'Site & boutique — mensuel 19 € TTC', product: siteProduct },
  { lookup_key: 'orfesync_site_yearly', unit_amount: 19000, interval: 'year', nickname: 'Site & boutique — annuel 190 € TTC', product: siteProduct },
];
const existing = await stripe.prices.list({ lookup_keys: want.map((w) => w.lookup_key), limit: 10 });
const byProduct = new Map();
for (const w of want) {
  let p = existing.data.find((x) => x.lookup_key === w.lookup_key);
  const productId = (x) => (typeof x.product === 'string' ? x.product : x.product.id);
  if (p && productId(p) === w.product.id && p.unit_amount === w.unit_amount) console.log(`✓ ${w.lookup_key} existe déjà (${p.id})`);
  else {
    const old = p;
    // transfer_lookup_key : la clé passe au nouveau prix, les abonnements en cours gardent l'ancien.
    p = await stripe.prices.create({ product: w.product.id, currency: 'eur', unit_amount: w.unit_amount, recurring: { interval: w.interval }, lookup_key: w.lookup_key, transfer_lookup_key: true, nickname: w.nickname, tax_behavior: 'inclusive' });
    if (old) await stripe.prices.update(old.id, { active: false });
    console.log(`+ ${w.lookup_key} créé (${p.id})${old ? ` — remplace ${old.id}, archivé` : ''}`);
  }
  byProduct.set(w.product.id, [...(byProduct.get(w.product.id) ?? []), p.id]);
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
    subscription_update: { enabled: true, default_allowed_updates: ['price', 'promotion_code'], proration_behavior: 'create_prorations', products: [...byProduct].map(([id, ids]) => ({ product: id, prices: ids })) },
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

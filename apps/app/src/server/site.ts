import 'server-only';
/**
 * Sites & boutiques côté serveur de l'app (docs/17_SITE_BOUTIQUE.md) : accès, présentation de « mon site »,
 * Stripe Connect, domaines personnalisés, e-mails de commande.
 */
import { NextResponse, type NextRequest } from 'next/server';
import Stripe from 'stripe';
import { eq } from 'drizzle-orm';
import { createDb, schema, type Db } from '@orfesync/db-server';
import { getOffer, siteCatalog, siteContent, siteSettings, type SiteRow, type SiteOrderRow } from '@orfesync/db-server/site';
import { formatPrice, goLiveBlockers, siteUrl, subdomainUrl, trackingUrl, type GoLiveBlocker, type SiteContent, type SiteOrder, type SiteSettings } from '@orfesync/site-kit';
import { sendEmail } from './email';
import { workshopEmail, workshopFrom } from '@orfesync/auth/email';
import { requireUser } from './session';

export type SiteUser = { id: string; email: string; name: string; createdAt: Date };

/** Modèle des adresses de sous-domaine : `https://{slug}.orfesync.fr` (dev : `http://{slug}.localhost:6303`). */
export function sitesBase(): string {
  if (process.env.NEXT_PUBLIC_SITES_URL) return process.env.NEXT_PUBLIC_SITES_URL;
  return process.env.NODE_ENV === 'development' ? 'http://{slug}.localhost:6303' : `https://{slug}.${process.env.SITES_ROOT_DOMAIN ?? 'orfesync.fr'}`;
}

export const getDb = () => createDb(process.env.DATABASE_URL!);

/**
 * Session + base ; `needOffer` : l'offre `site` est exigée (403 `{ error: 'offer' }`).
 * Un admin (Léo) passe toujours : il prépare les sites des ateliers pilotes.
 */
export async function siteAuth(req: NextRequest, needOffer = true): Promise<{ error: NextResponse } | { user: SiteUser; db: Db; offer: 'app' | 'site' }> {
  if (!process.env.DATABASE_URL) return { error: NextResponse.json({ error: 'Service indisponible.' }, { status: 503 }) };
  const u = await requireUser(req);
  if (!u) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  const db = getDb();
  const offer = await getOffer(db, u.id);
  if (needOffer && offer !== 'site' && (u as { role?: string }).role !== 'admin') return { error: NextResponse.json({ error: 'offer' }, { status: 403 }) };
  return { user: { id: u.id, email: u.email, name: u.name, createdAt: new Date(u.createdAt) }, db, offer };
}

export function newSecret(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}

export interface MySite {
  id: string;
  slug: string;
  theme: string;
  status: string;
  primaryHost: string | null;
  urls: { subdomain: string; primary: string; preview: string };
  content: SiteContent;
  settings: SiteSettings;
  catalog: { publishedAt: string; source: string; products: number } | null;
  contentPublishedAt: string | null;
  liveAt: string | null;
  stripe: { connected: boolean; chargesEnabled: boolean; detailsSubmitted: boolean };
  domains: { hostname: string; status: string; records: unknown; error: string | null }[];
  blockers: GoLiveBlocker[];
}

export async function mySite(db: Db, s: SiteRow): Promise<MySite> {
  const domains = await db.select().from(schema.siteDomain).where(eq(schema.siteDomain.siteId, s.id));
  const catalog = siteCatalog(s);
  const sub = subdomainUrl(s.slug, sitesBase());
  const primary = s.primaryHost ? siteUrl({ slug: s.slug, primaryHost: s.primaryHost }) : sub;
  return {
    id: s.id,
    slug: s.slug,
    theme: s.theme,
    status: s.status,
    primaryHost: s.primaryHost,
    urls: { subdomain: sub, primary, preview: `${sub}/?apercu=${s.previewToken}` },
    content: siteContent(s),
    settings: siteSettings(s),
    catalog: catalog ? { publishedAt: catalog.publishedAt, source: catalog.source, products: catalog.products.length } : null,
    contentPublishedAt: s.contentPublishedAt?.toISOString() ?? null,
    liveAt: s.liveAt?.toISOString() ?? null,
    stripe: { connected: !!s.stripeAccountId, chargesEnabled: s.stripeChargesEnabled, detailsSubmitted: s.stripeDetailsSubmitted },
    domains: domains.map((d) => ({ hostname: d.hostname, status: d.status, records: d.records, error: d.error })),
    blockers: goLiveBlockers({ chargesEnabled: s.stripeChargesEnabled, settings: siteSettings(s), catalog }),
  };
}

// ---------------------------------------------------------------- Stripe Connect
export function getStripe() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY, { httpClient: Stripe.createFetchHttpClient() });
}

/**
 * Compte Stripe de l'atelier (Accounts v2 : Stripe refuse la création v1 aux nouvelles plateformes) : tableau de bord
 * Stripe complet, frais et litiges portés par Stripe/l'atelier, aucune commission. Paiements en charges directes
 * (Checkout sur le compte de l'atelier) : la configuration `merchant` suffit.
 */
export async function ensureConnectedAccount(stripe: Stripe, db: Db, s: SiteRow, user: SiteUser): Promise<string> {
  if (s.stripeAccountId) return s.stripeAccountId;
  const legal = siteSettings(s).legal;
  const url = subdomainUrl(s.slug, sitesBase());
  const acct = await stripe.v2.core.accounts.create({
    contact_email: legal.email || user.email,
    display_name: siteContent(s).brand.name,
    dashboard: 'full',
    identity: { country: 'FR' },
    defaults: { currency: 'eur', locales: ['fr-FR'], responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' } },
    configuration: { merchant: { mcc: '5944', capabilities: { card_payments: { requested: true } }, ...(url.startsWith('https://') ? { support: { url } } : {}) } },
    metadata: { app: 'orfesync', userId: user.id, siteId: s.id },
  });
  await db.update(schema.site).set({ stripeAccountId: acct.id, updatedAt: new Date() }).where(eq(schema.site.id, s.id));
  return acct.id;
}

/** Lien d'activation hébergé par Stripe (Account Links v2). */
export async function onboardingLink(stripe: Stripe, account: string, app: string): Promise<string> {
  const link = await stripe.v2.core.accountLinks.create({
    account,
    use_case: {
      type: 'account_onboarding',
      account_onboarding: {
        collection_options: { fields: 'eventually_due' },
        refresh_url: `${app}/site/reglages?stripe=relancer`,
        return_url: `${app}/site/reglages?stripe=retour`,
      },
    },
  });
  return link.url;
}

/** Relit l'état du compte connecté (l'API v1 lit aussi les comptes v2) et le garde en base. */
export async function refreshAccount(stripe: Stripe, db: Db, s: SiteRow) {
  if (!s.stripeAccountId) return { connected: false, chargesEnabled: false, detailsSubmitted: false };
  const a = await stripe.accounts.retrieve(s.stripeAccountId);
  const v = { stripeChargesEnabled: !!a.charges_enabled, stripeDetailsSubmitted: !!a.details_submitted };
  if (v.stripeChargesEnabled !== s.stripeChargesEnabled || v.stripeDetailsSubmitted !== s.stripeDetailsSubmitted) {
    await db.update(schema.site).set({ ...v, updatedAt: new Date() }).where(eq(schema.site.id, s.id));
  }
  return { connected: true, chargesEnabled: v.stripeChargesEnabled, detailsSubmitted: v.stripeDetailsSubmitted };
}

// ---------------------------------------------------------------- Domaines personnalisés
export const cnameTarget = () => process.env.SITES_CNAME_TARGET ?? `domains.${process.env.SITES_ROOT_DOMAIN ?? 'orfesync.fr'}`;

export type DnsRecord = { type: 'CNAME' | 'TXT'; name: string; value: string; purpose: 'route' | 'ownership' | 'ssl' };

/** Réponse DNS publique (DNS-over-HTTPS de Cloudflare). */
async function doh(name: string, type: 'CNAME' | 'A' | 'TXT'): Promise<string[]> {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r?.ok) return [];
  const j = (await r.json().catch(() => null)) as { Answer?: { data: string }[] } | null;
  return (j?.Answer ?? []).map((a) => a.data.replace(/\.$/, '').replace(/^"|"$/g, '').toLowerCase());
}

const cf = () => (process.env.CF_API_TOKEN && process.env.CF_ZONE_ID ? { token: process.env.CF_API_TOKEN, zone: process.env.CF_ZONE_ID } : null);

async function cfCall<T>(path: string, init: RequestInit = {}): Promise<T> {
  const c = cf()!;
  const r = await fetch(`https://api.cloudflare.com/client/v4/zones/${c.zone}${path}`, { ...init, headers: { authorization: `Bearer ${c.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const j = (await r.json()) as { success: boolean; result: T; errors?: { message: string }[] };
  if (!j.success) throw new Error(j.errors?.map((e) => e.message).join(' ; ') || `Cloudflare ${r.status}`);
  return j.result;
}

type CfHostname = { id: string; status: string; ssl?: { status?: string; validation_records?: { txt_name?: string; txt_value?: string }[] }; ownership_verification?: { name?: string; value?: string } };

/** Crée le nom d'hôte chez Cloudflare for SaaS si configuré ; renvoie les enregistrements à poser. */
export async function registerHostname(hostname: string): Promise<{ cfId: string | null; records: DnsRecord[] }> {
  const records: DnsRecord[] = [{ type: 'CNAME', name: hostname, value: cnameTarget(), purpose: 'route' }];
  if (!cf()) return { cfId: null, records };
  const h = await cfCall<CfHostname>('/custom_hostnames', { method: 'POST', body: JSON.stringify({ hostname, ssl: { method: 'http', type: 'dv', settings: { min_tls_version: '1.2' } } }) });
  if (h.ownership_verification?.name && h.ownership_verification.value) records.push({ type: 'TXT', name: h.ownership_verification.name, value: h.ownership_verification.value, purpose: 'ownership' });
  return { cfId: h.id, records };
}

export async function removeHostname(cfId: string | null) {
  if (cfId && cf()) await cfCall(`/custom_hostnames/${cfId}`, { method: 'DELETE' }).catch((e) => console.error('[site domain] suppression Cloudflare', e));
}

/** Vérifie le DNS (et le certificat si Cloudflare for SaaS est configuré) ; renvoie le nouvel état. */
export async function checkHostname(hostname: string, cfId: string | null): Promise<{ status: 'pending_dns' | 'pending_ssl' | 'active' | 'error'; error: string | null }> {
  const target = cnameTarget().toLowerCase();
  const cname = await doh(hostname, 'CNAME');
  if (!cname.includes(target)) {
    return { status: 'pending_dns', error: cname.length ? `Le nom pointe vers ${cname[0]} au lieu de ${target}.` : `Aucun enregistrement CNAME vers ${target} trouvé pour l’instant (la propagation peut prendre jusqu’à quelques heures).` };
  }
  if (!cf()) {
    // Sans Cloudflare for SaaS configuré, le certificat ne peut pas être émis automatiquement : à faire par l'équipe.
    return { status: 'pending_ssl', error: 'DNS correct. Le certificat sera activé par l’équipe OrfèSync.' };
  }
  if (!cfId) return { status: 'error', error: 'Nom d’hôte non enregistré : supprimez puis ajoutez de nouveau le domaine.' };
  const h = await cfCall<CfHostname>(`/custom_hostnames/${cfId}`);
  if (h.status === 'active' && h.ssl?.status === 'active') return { status: 'active', error: null };
  return { status: 'pending_ssl', error: `Certificat en cours (${h.ssl?.status ?? h.status}).` };
}

// ---------------------------------------------------------------- E-mails de commande
function orderRows(o: SiteOrder) {
  return [
    ...o.lines.map((l) => ({ k: `${l.qty} × ${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ''}`, v: formatPrice(l.qty * l.unitCents) })),
    { k: o.shipping.label, v: formatPrice(o.shippingCents, { free: 'Offerte' }) },
    { k: 'Total', v: formatPrice(o.totalCents), total: true },
  ];
}

const addressLines = (o: SiteOrder) => (o.address ? [o.address.name, o.address.line1, o.address.line2, [o.address.postalCode, o.address.city].filter(Boolean).join(' '), o.address.country].filter(Boolean).join(', ') : '');

/** Destinataire des notifications de l'atelier. */
export async function workshopNotifyEmail(db: Db, s: SiteRow): Promise<string | null> {
  const st = siteSettings(s);
  if (st.notifyEmail) return st.notifyEmail;
  const [u] = await db.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, s.userId));
  return st.legal.email ?? u?.email ?? null;
}

export async function sendOrderEmails(db: Db, s: SiteRow, o: SiteOrder) {
  const c = siteContent(s);
  const name = c.brand.name;
  const replyTo = (await workshopNotifyEmail(db, s)) ?? undefined;
  const site = siteUrl({ slug: s.slug, primaryHost: s.primaryHost }, sitesBase());
  if (o.customer.email) {
    const mail = workshopEmail({
      workshop: { name, accent: c.brand.accent, ...(c.brand.logo?.url?.startsWith('https://') ? { logoUrl: c.brand.logo.url } : {}) },
      subject: `Votre commande n° ${o.number} — ${name}`,
      eyebrow: `Commande n° ${o.number}`,
      title: 'Merci pour votre commande',
      paragraphs: [
        `Bonjour${o.customer.name ? ` ${o.customer.name.split(' ')[0]}` : ''}, votre paiement est bien reçu. ${o.shipping.pickup ? 'Nous vous écrivons dès que votre commande est prête à être retirée.' : 'Nous vous écrivons dès que votre colis part, avec son suivi.'}`,
        ...(addressLines(o) ? [`Livraison : ${addressLines(o)}`] : []),
      ],
      rows: orderRows(o),
      cta: { label: 'Revenir sur la boutique', url: site },
      audience: 'client',
      poweredBy: true,
      replyable: !!replyTo,
    });
    await sendEmail({ to: o.customer.email, from: workshopFrom(name), replyTo, subject: `Votre commande n° ${o.number} — ${name}`, text: mail.text, html: mail.html, maskRecipient: true }).catch((e) => console.error('[site order mail] cliente', e));
  }
  if (replyTo) {
    const app = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr').replace(/\/$/, '');
    await sendEmail({
      to: replyTo,
      subject: `Nouvelle commande n° ${o.number} — ${formatPrice(o.totalCents)}`,
      text: [`Nouvelle commande sur ${name} : n° ${o.number}, ${formatPrice(o.totalCents)}.`, ...o.lines.map((l) => `- ${l.qty} × ${l.name}${l.variantLabel ? ` (${l.variantLabel})` : ''}`), `Livraison : ${o.shipping.label}`, `Cliente : ${o.customer.name ?? ''} ${o.customer.email ?? ''}`, '', `À préparer dans OrfèSync : ${app}/site/commandes`].join('\n'),
    }).catch((e) => console.error('[site order mail] atelier', e));
  }
}

export async function sendShippedEmail(s: SiteRow, o: SiteOrder, replyTo?: string) {
  if (!o.customer.email) return;
  const c = siteContent(s);
  const name = c.brand.name;
  const url = trackingUrl(o.carrier, o.tracking);
  const mail = workshopEmail({
    workshop: { name, accent: c.brand.accent, ...(c.brand.logo?.url?.startsWith('https://') ? { logoUrl: c.brand.logo.url } : {}) },
    subject: o.shipping.pickup ? `Votre commande n° ${o.number} est prête — ${name}` : `Votre commande n° ${o.number} est en route — ${name}`,
    eyebrow: `Commande n° ${o.number}`,
    title: o.shipping.pickup ? 'Votre commande est prête' : 'Votre bijou est en route',
    paragraphs: o.shipping.pickup
      ? ['Votre commande vous attend à l’atelier. Répondez à cet e-mail pour convenir d’un moment.']
      : [`Votre colis vient de partir${o.carrier ? ` (${o.carrier})` : ''}.${o.tracking ? ` Numéro de suivi : ${o.tracking}.` : ''}`],
    rows: orderRows(o),
    ...(url ? { cta: { label: 'Suivre mon colis', url } } : {}),
    audience: 'client',
    poweredBy: true,
    replyable: !!replyTo,
  });
  await sendEmail({ to: o.customer.email, from: workshopFrom(name), replyTo, subject: mail.subject ?? `Commande n° ${o.number}`, text: mail.text, html: mail.html, maskRecipient: true });
}

export type { SiteOrderRow };

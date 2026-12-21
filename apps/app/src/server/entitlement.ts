import 'server-only';
import { eq } from 'drizzle-orm';
import { createDb, schema, DEFAULT_TRIAL_DAYS, startPendingTrial } from '@orfesync/db-server';

export const GRACE_DAYS = 7;

const b64url = (b: Uint8Array | string) =>
  Buffer.from(typeof b === 'string' ? b : b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

/**
 * Statut d'accès : essai (durée choisie par l'admin, démarrée à la 1re connexion — docs/15_ADMIN.md §2), puis abonnement
 * (table entitlement, alimentée par Stripe). Comptes anciens sans ligne : essai de 30 j depuis la création du compte.
 */
export async function computeEntitlement(userId: string, createdAt: Date) {
  const db = createDb(process.env.DATABASE_URL!);
  const [row] = await db.select().from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
  // Filet de sécurité : essai encore « en attente » (le hook de connexion n'a pas pu le démarrer) → il démarre maintenant.
  const started = row && row.status === 'trialing' && !row.trialEndsAt ? await startPendingTrial(db, userId).catch(() => null) : null;
  const trialEndsAt = row?.trialEndsAt ?? started ?? new Date((row?.trialDays ? Date.now() : createdAt.getTime()) + (row?.trialDays ?? DEFAULT_TRIAL_DAYS) * 864e5);
  const periodEnd = row?.currentPeriodEnd;
  const now = Date.now();
  let status = (row?.status ?? 'trialing') as 'trialing' | 'active' | 'past_due' | 'read_only' | 'suspended';
  if (status === 'trialing' && trialEndsAt.getTime() < now) status = 'read_only';
  // Abonnement résilié ou paiement abandonné alors que l'essai court encore : l'essai reste acquis jusqu'à son terme.
  if (status === 'read_only' && row?.stripeSubscriptionId && trialEndsAt.getTime() > now) status = 'trialing';
  if (status === 'active' && periodEnd && periodEnd.getTime() + GRACE_DAYS * 864e5 < now) status = 'read_only';
  const validUntil = new Date(Math.max(trialEndsAt.getTime(), periodEnd?.getTime() ?? 0) + GRACE_DAYS * 864e5);
  return { status, plan: row?.plan ?? null, offer: (row?.offer === 'site' ? 'site' : 'app') as 'app' | 'site', trialEndsAt: trialEndsAt.toISOString(), validUntil: validUntil.toISOString(), currentPeriodEnd: periodEnd?.toISOString() ?? null, cancelAtPeriodEnd: !!row?.cancelAtPeriodEnd, hasSubscription: !!row?.stripeSubscriptionId };
}

/** JWT EdDSA signé — vérifiable hors-ligne par l'app avec la clé publique. */
export async function signEntitlement(sub: string, payload: Record<string, unknown>) {
  const jwk = JSON.parse(Buffer.from(process.env.ENTITLEMENT_PRIVATE_JWK!, 'base64').toString()) as JsonWebKey;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['sign']);
  const header = b64url(JSON.stringify({ alg: 'EdDSA', typ: 'JWT' }));
  const body = b64url(JSON.stringify({ sub, iat: Math.floor(Date.now() / 1000), ...payload }));
  const sig = new Uint8Array(await crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(`${header}.${body}`)));
  return `${header}.${body}.${b64url(sig)}`;
}

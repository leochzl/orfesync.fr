import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

/** Durées d'essai proposées par l'admin (docs/15_ADMIN.md §2). */
export const TRIAL_CHOICES = [
  { days: 14, label: '14 jours' },
  { days: 30, label: '30 jours' },
  { days: 90, label: '3 mois' },
  { days: 180, label: '6 mois' },
] as const;
export const DEFAULT_TRIAL_DAYS = 30;

/** « 14 jours », « 3 mois »… (libellé lisible d'une durée d'essai en jours). */
export function trialLabel(days: number | null | undefined): string {
  const d = days ?? DEFAULT_TRIAL_DAYS;
  const known = TRIAL_CHOICES.find((c) => c.days === d);
  if (known) return known.label;
  return d % 30 === 0 && d >= 60 ? `${d / 30} mois` : `${d} jours`;
}

/** Ramène une valeur saisie à une durée valide (1 à 365 jours), sinon la durée par défaut. */
export function normalizeTrialDays(v: unknown, fallback = DEFAULT_TRIAL_DAYS): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 365 ? n : fallback;
}

type Db = NodePgDatabase<typeof schema>;

/**
 * Démarre l'essai « en attente » d'un compte (durée fixée, date de fin vide) : appelé à la première connexion à l'app.
 * Idempotent : ne fait rien si l'essai a déjà démarré. Renvoie la date de fin si l'essai vient de démarrer.
 */
export async function startPendingTrial(db: Db, userId: string, now = new Date()): Promise<Date | null> {
  const [row] = await db
    .select({ trialDays: schema.entitlement.trialDays })
    .from(schema.entitlement)
    .where(and(eq(schema.entitlement.userId, userId), eq(schema.entitlement.status, 'trialing'), isNull(schema.entitlement.trialEndsAt), isNotNull(schema.entitlement.trialDays)));
  if (!row?.trialDays) return null;
  const trialEndsAt = new Date(now.getTime() + row.trialDays * 864e5);
  const done = await db
    .update(schema.entitlement)
    .set({ trialStartedAt: now, trialEndsAt, updatedAt: now })
    .where(and(eq(schema.entitlement.userId, userId), isNull(schema.entitlement.trialEndsAt)))
    .returning({ userId: schema.entitlement.userId });
  return done.length ? trialEndsAt : null;
}

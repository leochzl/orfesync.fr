import { DEFAULT_REMINDER_STEPS } from './params';
import { invoiceTotals } from './totals';
import type { Cents, Invoice, IsoDate, Workshop } from './types';
import { addDays, day, diffDays } from './util';

export interface PaymentContext {
  /** Régime de TVA de l'atelier ; par défaut franchise en base (cas micro-entreprise). */
  workshop?: Pick<Workshop, 'vatRegime'>;
  /** Factures d'acompte (seules celles listées dans `inv.depositIds` sont déduites, pour leur montant TTC). */
  deposits?: readonly Invoice[];
}

const DEFAULT_WORKSHOP: Pick<Workshop, 'vatRegime'> = { vatRegime: 'franchise' };

export type PaymentStatus = 'unpaid' | 'partial' | 'paid' | 'overdue';

/** Somme des paiements enregistrés. */
export function paidCents(inv: Pick<Invoice, 'payments'>): Cents {
  return inv.payments.reduce((s, p) => s + p.amountCents, 0);
}

/** Reste dû TTC = total − acomptes facturés déduits − paiements (négatif si trop-perçu). */
export function balanceCents(inv: Invoice, ctx: PaymentContext = {}): Cents {
  const ws = ctx.workshop ?? DEFAULT_WORKSHOP;
  const ids = new Set(inv.depositIds ?? []);
  const depositsCents = (ctx.deposits ?? [])
    .filter((d) => ids.has(d.id) && d.status !== 'cancelled')
    .reduce((s, d) => s + invoiceTotals(d, ws).ttcCents, 0);
  return invoiceTotals(inv, ws).ttcCents - depositsCents - paidCents(inv);
}

/**
 * État de paiement à une date : « overdue » si émis, échéance passée et reste dû > 0.
 * Un devis ou un brouillon n'est jamais « en retard ».
 */
export function paymentStatus(inv: Invoice, today: IsoDate, ctx: PaymentContext = {}): PaymentStatus {
  if (inv.kind === 'quote') return 'unpaid';
  const balance = balanceCents(inv, ctx);
  if (balance <= 0) return 'paid';
  if (inv.status === 'issued' && inv.dueAt && day(today) > day(inv.dueAt)) return 'overdue';
  return paidCents(inv) > 0 ? 'partial' : 'unpaid';
}

export interface Reminder {
  /** Niveau de relance (1 = première). */
  level: number;
  /** Jours après échéance prévus pour ce niveau. */
  daysAfterDue: number;
  /** Date à laquelle ce niveau est devenu exigible. */
  dueOn: IsoDate;
  daysOverdue: number;
  balanceCents: Cents;
  /** Date du niveau suivant, ou null si c'est le dernier. */
  nextOn: IsoDate | null;
}

/**
 * Prochaine relance due à `today` (le niveau le plus élevé atteint), ou null.
 * `ctx.sentCount` = nombre de relances déjà envoyées (null si ce niveau est déjà envoyé).
 */
export function reminderSchedule(
  inv: Invoice,
  today: IsoDate,
  steps: readonly number[] = DEFAULT_REMINDER_STEPS,
  ctx: PaymentContext & { sentCount?: number } = {},
): Reminder | null {
  if (inv.kind !== 'invoice' && inv.kind !== 'deposit') return null;
  if (inv.status !== 'issued' || !inv.dueAt) return null;
  const balance = balanceCents(inv, ctx);
  if (balance <= 0) return null;
  const sorted = [...steps].sort((a, b) => a - b);
  const overdue = diffDays(today, inv.dueAt);
  let level = 0;
  for (let i = 0; i < sorted.length; i++) if (overdue >= sorted[i]!) level = i + 1;
  if (level === 0 || level <= (ctx.sentCount ?? 0)) return null;
  const daysAfterDue = sorted[level - 1]!;
  const next = sorted[level];
  return {
    level,
    daysAfterDue,
    dueOn: addDays(inv.dueAt, daysAfterDue),
    daysOverdue: overdue,
    balanceCents: balance,
    nextOn: next === undefined ? null : addDays(inv.dueAt, next),
  };
}

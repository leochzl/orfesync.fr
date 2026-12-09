import { VAT_PARAMS } from './params';
import { invoiceTotals, kindSign } from './totals';
import type { Cents, Invoice, IsoDate, LineNature, PosSale, Workshop } from './types';
import { inRange, pctToBp, roundHalfAway, splitProrata } from './util';

export type RevenueBasis = 'cash' | 'accrual';

export interface RevenueSplit {
  salesCents: Cents;
  servicesCents: Cents;
  totalCents: Cents;
}

export interface RevenueOptions {
  /** Régime de TVA ; par défaut franchise en base. Le CA retenu est toujours HT. */
  workshop?: Pick<Workshop, 'vatRegime'>;
  /** Tickets de caisse de salon (ceux rattachés à une facture sont ignorés : comptés via la facture). */
  posSales?: readonly PosSale[];
}

const DEFAULT_WORKSHOP: Pick<Workshop, 'vatRegime'> = { vatRegime: 'franchise' };

/** Montants TTC d'un ticket de caisse par nature, et HT correspondants. */
export function posSaleSplit(
  sale: PosSale,
  workshop: Pick<Workshop, 'vatRegime'> = DEFAULT_WORKSHOP,
): { ttc: Record<LineNature, Cents>; ht: Record<LineNature, Cents> } {
  const ttc: Record<LineNature, Cents> = { sale: 0, service: 0 };
  const ht: Record<LineNature, Cents> = { sale: 0, service: 0 };
  for (const l of sale.lines) {
    const nature = l.nature ?? 'sale';
    const amount = roundHalfAway((l.qty ?? 1) * l.priceCents);
    ttc[nature] += amount;
    const bp = workshop.vatRegime === 'franchise' ? 0 : pctToBp(l.vatRatePct ?? VAT_PARAMS.defaultRatePct);
    ht[nature] += roundHalfAway((amount * 10_000) / (10_000 + bp));
  }
  return { ttc, ht };
}

/**
 * Chiffre d'affaires HT par nature sur [from, to] (dates incluses).
 * - `cash` (par défaut, règle micro : CA déclaré = encaissé) : chaque paiement est ventilé
 *   ventes / prestations au prorata des lignes du document ; un remboursement d'avoir est négatif.
 * - `accrual` : factures et avoirs émis sur la période (les factures d'acompte sont exclues,
 *   la facture de solde portant le montant total).
 * Devis, brouillons et documents annulés sont ignorés en `accrual` ; en `cash` tout encaissement compte.
 */
export function revenueByNature(
  invoices: readonly Invoice[],
  from: IsoDate,
  to: IsoDate,
  basis: RevenueBasis = 'cash',
  opts: RevenueOptions = {},
): RevenueSplit {
  const ws = opts.workshop ?? DEFAULT_WORKSHOP;
  let sales = 0;
  let services = 0;
  for (const inv of invoices) {
    const sign = kindSign(inv.kind);
    if (sign === 0) continue;
    const t = invoiceTotals(inv, ws);
    if (basis === 'cash') {
      if (t.ttcCents === 0) continue;
      for (const p of inv.payments) {
        if (!inRange(p.at, from, to)) continue;
        const payHt = roundHalfAway((p.amountCents * t.htCents) / t.ttcCents);
        const [s, v] = splitProrata(payHt, t.bySale.htCents, t.byService.htCents);
        sales += sign * s;
        services += sign * v;
      }
    } else {
      if (inv.kind === 'deposit') continue;
      if (inv.status !== 'issued' && inv.status !== 'paid') continue;
      if (!inv.issuedAt || !inRange(inv.issuedAt, from, to)) continue;
      sales += sign * t.bySale.htCents;
      services += sign * t.byService.htCents;
    }
  }
  for (const sale of opts.posSales ?? []) {
    if (sale.invoiceId || !inRange(sale.at, from, to)) continue;
    const { ht } = posSaleSplit(sale, ws);
    sales += ht.sale;
    services += ht.service;
  }
  sales = sales || 0;
  services = services || 0;
  return { salesCents: sales, servicesCents: services, totalCents: sales + services };
}

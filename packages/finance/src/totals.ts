import { VAT_PARAMS } from './params';
import type { Cents, Invoice, InvoiceKind, InvoiceLine, LineNature, Workshop } from './types';
import { applyPct, neg, roundHalfAway } from './util';

export interface AmountTriple {
  htCents: Cents;
  vatCents: Cents;
  ttcCents: Cents;
}

export interface VatByRate {
  ratePct: number;
  baseCents: Cents;
  vatCents: Cents;
}

export interface InvoiceTotals extends AmountTriple {
  bySale: AmountTriple;
  byService: AmountTriple;
  vatByRate: VatByRate[];
}

/** Montant HT d'une ligne : qty × prix unitaire, arrondi au centime. */
export function lineTotalCents(line: Pick<InvoiceLine, 'qty' | 'unitPriceCents'>): Cents {
  return roundHalfAway(line.qty * line.unitPriceCents);
}

/** Taux de TVA effectif d'une ligne (0 en franchise en base). */
export function lineVatRatePct(line: Pick<InvoiceLine, 'vatRatePct'>, workshop: Pick<Workshop, 'vatRegime'>): number {
  if (workshop.vatRegime === 'franchise') return 0;
  return line.vatRatePct ?? VAT_PARAMS.defaultRatePct;
}

/**
 * Totaux d'un document (valeurs positives, telles qu'imprimées).
 * TVA arrondie par taux (base × taux), puis ventilée ventes / prestations.
 */
export function invoiceTotals(inv: Pick<Invoice, 'lines'>, workshop: Pick<Workshop, 'vatRegime'>): InvoiceTotals {
  const bases = new Map<number, Record<LineNature, number>>();
  for (const line of inv.lines) {
    const rate = lineVatRatePct(line, workshop);
    const entry = bases.get(rate) ?? { sale: 0, service: 0 };
    entry[line.nature] += lineTotalCents(line);
    bases.set(rate, entry);
  }
  const vatByRate: VatByRate[] = [];
  let saleHt = 0;
  let serviceHt = 0;
  let saleVat = 0;
  let vat = 0;
  for (const [ratePct, b] of [...bases.entries()].sort((x, y) => y[0] - x[0])) {
    const baseCents = b.sale + b.service;
    const vatCents = applyPct(baseCents, ratePct);
    vatByRate.push({ ratePct, baseCents, vatCents });
    saleHt += b.sale;
    serviceHt += b.service;
    saleVat += applyPct(b.sale, ratePct);
    vat += vatCents;
  }
  const serviceVat = vat - saleVat;
  const htCents = saleHt + serviceHt;
  return {
    htCents,
    vatCents: vat,
    ttcCents: htCents + vat,
    bySale: { htCents: saleHt, vatCents: saleVat, ttcCents: saleHt + saleVat },
    byService: { htCents: serviceHt, vatCents: serviceVat, ttcCents: serviceHt + serviceVat },
    vatByRate,
  };
}

/** Signe comptable d'un type de document : facture/acompte +1, avoir −1, devis 0 (non comptable). */
export function kindSign(kind: InvoiceKind): 1 | -1 | 0 {
  if (kind === 'credit_note') return -1;
  if (kind === 'quote') return 0;
  return 1;
}

/** Totaux comptables signés : un avoir donne des montants négatifs, un devis des zéros. */
export function signedTotal(inv: Pick<Invoice, 'lines' | 'kind'>, workshop: Pick<Workshop, 'vatRegime'>): InvoiceTotals {
  const t = invoiceTotals(inv, workshop);
  const s = kindSign(inv.kind);
  const f = (x: number): number => (s === 0 ? 0 : s < 0 ? neg(x) : x);
  const triple = (a: AmountTriple): AmountTriple => ({ htCents: f(a.htCents), vatCents: f(a.vatCents), ttcCents: f(a.ttcCents) });
  return {
    ...triple(t),
    bySale: triple(t.bySale),
    byService: triple(t.byService),
    vatByRate: t.vatByRate.map((r) => ({ ratePct: r.ratePct, baseCents: f(r.baseCents), vatCents: f(r.vatCents) })),
  };
}

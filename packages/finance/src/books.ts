import { posSaleSplit } from './revenue';
import { invoiceTotals, kindSign } from './totals';
import type { Cents, Invoice, IsoDate, LineNature, PaymentMethod, PosSale, Purchase, Workshop } from './types';
import { day, neg, splitProrata } from './util';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  card: 'Carte',
  transfer: 'Virement',
  check: 'Chèque',
  other: 'Autre',
};

export interface PurchaseRegister {
  year: number;
  rows: Purchase[];
  totalCents: Cents;
}

/** Registre des achats d'une année, trié chronologiquement (puis fournisseur), avec total. */
export function purchaseRegister(purchases: readonly Purchase[], year: number): PurchaseRegister {
  const y = String(year);
  const rows = purchases
    .filter((p) => day(p.date).slice(0, 4) === y)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => day(a.p.date).localeCompare(day(b.p.date)) || a.p.supplier.localeCompare(b.p.supplier, 'fr') || a.i - b.i)
    .map(({ p }) => p);
  return { year, rows, totalCents: rows.reduce((s, p) => s + p.amountCents, 0) };
}

export interface RecetteRow {
  date: IsoDate;
  ref: string;
  client: string;
  nature: LineNature | 'mixed';
  /** Montant encaissé (négatif pour un remboursement d'avoir). */
  amountCents: Cents;
  /** Ventilation de l'encaissement au prorata des lignes du document. */
  saleCents: Cents;
  serviceCents: Cents;
  method: PaymentMethod;
  source: 'invoice' | 'pos';
}

export interface RecettesBook {
  year: number;
  rows: RecetteRow[];
  totalCents: Cents;
  salesCents: Cents;
  servicesCents: Cents;
}

function natureOf(sale: number, service: number): LineNature | 'mixed' {
  if (sale !== 0 && service !== 0) return 'mixed';
  return service !== 0 ? 'service' : 'sale';
}

/**
 * Livre des recettes : encaissements uniquement (paiements des factures, acomptes, remboursements d'avoirs,
 * tickets de caisse non rattachés à une facture), en ordre chronologique.
 * Les montants sont ceux encaissés (TTC si assujetti) ; `workshop` sert à la ventilation par nature.
 */
export function recettesBook(
  invoices: readonly Invoice[],
  posSales: readonly PosSale[] = [],
  year: number,
  workshop: Pick<Workshop, 'vatRegime'> = { vatRegime: 'franchise' },
): RecettesBook {
  const y = String(year);
  const rows: RecetteRow[] = [];
  for (const inv of invoices) {
    const sign = kindSign(inv.kind);
    if (sign === 0) continue;
    const t = invoiceTotals(inv, workshop);
    for (const p of inv.payments) {
      if (day(p.at).slice(0, 4) !== y) continue;
      let [s, v] = splitProrata(p.amountCents, t.bySale.ttcCents, t.byService.ttcCents);
      if (sign < 0) [s, v] = [neg(s), neg(v)];
      rows.push({
        date: day(p.at),
        ref: inv.number ?? inv.id,
        client: inv.clientName ?? '',
        nature: natureOf(s, v),
        amountCents: s + v,
        saleCents: s,
        serviceCents: v,
        method: p.method,
        source: 'invoice',
      });
    }
  }
  for (const sale of posSales) {
    if (sale.invoiceId || day(sale.at).slice(0, 4) !== y) continue;
    const { ttc } = posSaleSplit(sale, workshop);
    rows.push({
      date: day(sale.at),
      ref: sale.ref ?? sale.id,
      client: sale.clientName ?? '',
      nature: natureOf(ttc.sale, ttc.service),
      amountCents: ttc.sale + ttc.service,
      saleCents: ttc.sale,
      serviceCents: ttc.service,
      method: sale.method,
      source: 'pos',
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
  return {
    year,
    rows,
    totalCents: rows.reduce((s, r) => s + r.amountCents, 0),
    salesCents: rows.reduce((s, r) => s + r.saleCents, 0),
    servicesCents: rows.reduce((s, r) => s + r.serviceCents, 0),
  };
}

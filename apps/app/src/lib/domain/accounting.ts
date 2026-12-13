/**
 * Ma compta (phase 6) : adaptateurs du schéma local vers `@orfesync/finance` (livre des recettes, registre des achats,
 * URSSAF micro-BIC, seuils, exports). Tous les montants sont des ESTIMATIONS calculées avec des paramètres datés
 * (packages/finance/src/params.ts), à faire valider par l'experte-comptable.
 */
import {
  PURCHASES_CSV_COLUMNS,
  RECETTES_CSV_COLUMNS,
  purchaseRegister,
  recettesBook,
  revenueByNature,
  thresholdStatus,
  toAccountingCsv,
  urssafDeclaration,
  type CsvColumn,
  type Invoice,
  type PosSale as FinancePosSale,
  type Purchase as FinancePurchase,
} from '@orfesync/finance';
import type { Expense, InvoiceRecord, LocalStore, PosSale, Purchase, Workshop } from '@orfesync/db-local';
import { KIND_LABEL, financeInvoices, isoDay, toFinanceMethod, totalsOf } from './invoices';

export const BANNER = 'Estimations à faire valider par votre experte-comptable.';

export const EXPENSE_CATEGORY_LABEL: Record<Expense['category'], string> = {
  matiere: 'Matière (métal, pierres)',
  fournitures: 'Fournitures',
  outillage: 'Outillage',
  salons: 'Salons et marchés',
  garantie: 'Garantie et poinçonnage',
  emballage: 'Emballages',
  transport: 'Transport, envois',
  logiciel: 'Logiciels, abonnements',
  banque: 'Frais bancaires',
  autre: 'Autre',
};

/** Documents comptables : émis (ni brouillons, ni devis). */
export function bookInvoices(records: readonly InvoiceRecord[]): Invoice[] {
  return financeInvoices(records.filter((r) => r.status !== 'draft')).filter((i) => i.kind !== 'quote');
}

/**
 * Ticket de caisse local → ticket `finance` (la remise devient une ligne négative).
 * Ticket annulé (`cancelPosSale`) : l'encaissement d'origine reste à sa date et une ligne négative du même montant,
 * même mode de paiement, est ajoutée à la date de l'annulation (comme le remboursement d'un avoir).
 */
export function financePosSales(sales: readonly PosSale[]): FinancePosSale[] {
  return sales
    // Ticket sans pièce de l'atelier (ventes de partenaires seules, stand partagé) : rien en recettes.
    .filter((s) => !s.deletedAt && s.lines.length > 0)
    .flatMap((s) => {
      const t = financePosSale(s);
      if (!s.cancelledAt) return [t];
      return [t, { ...t, id: `${s.id}:annulation`, ref: `${t.ref} (annulation)`, at: s.cancelledAt.slice(0, 10), lines: t.lines.map((l) => ({ ...l, priceCents: -l.priceCents })) }];
    });
}

function financePosSale(s: PosSale): FinancePosSale {
  return {
    id: s.id,
    // Vente en ligne : le n° de commande de la boutique suit le n° de ticket (rapprochement avec les virements de la plateforme)
    ref: s.channel === 'eshop' && s.externalRef ? `${s.number} · en ligne n° ${s.externalRef}` : s.number,
    at: s.at.slice(0, 10),
    lines: [
      ...s.lines.map((l) => ({ label: l.label, nature: 'sale' as const, priceCents: l.priceCents, pieceId: l.pieceId })),
      ...(s.discountCents ? [{ label: 'Remise', nature: 'sale' as const, priceCents: -s.discountCents }] : []),
    ],
    method: toFinanceMethod(s.method),
    ...(s.invoiceId ? { invoiceId: s.invoiceId } : {}),
  };
}

/** Achats (table `purchases`, hors matière cliente) + dépenses saisies, sans doublon (dépense liée à un achat). */
export function financePurchases(store: LocalStore): FinancePurchase[] {
  const purchases = store.all('purchases').filter((p: Purchase) => p.kind !== 'client_material' && p.totalCents > 0);
  const expenses = store.all('expenses');
  const linked = new Set(expenses.map((e) => e.purchaseId).filter(Boolean));
  const fromPurchases: FinancePurchase[] = purchases
    .filter((p) => !linked.has(p.id))
    .map((p) => {
      const cp = store.get('counterparties', p.counterpartyId);
      return {
        date: p.at.slice(0, 10),
        supplier: cp ? [cp.firstName, cp.name].filter(Boolean).join(' ') : p.kind === 'individual' ? 'Particulier' : 'Fournisseur',
        label: p.lines.map((l) => l.designation).filter(Boolean).join(', ') || (p.kind === 'individual' ? 'Rachat à un particulier' : 'Achat'),
        amountCents: p.totalCents,
        method: toFinanceMethod(p.payment?.method ?? 'transfer'),
        docRef: p.number,
      };
    });
  const fromExpenses: FinancePurchase[] = expenses.map((e) => ({
    date: e.date,
    supplier: e.supplier,
    label: `${e.label}${e.category ? ` (${EXPENSE_CATEGORY_LABEL[e.category]})` : ''}`,
    amountCents: e.amountCents,
    method: toFinanceMethod(e.method),
    ...(e.receiptBlobId ? { docRef: 'Justificatif joint' } : {}),
  }));
  return [...fromPurchases, ...fromExpenses];
}

export function recettes(store: LocalStore, year: number, w: Pick<Workshop, 'vatRegime'>) {
  return recettesBook(bookInvoices(store.all('invoices')), financePosSales(store.all('posSales')), year, w);
}

export function purchases(store: LocalStore, year: number) {
  return purchaseRegister(financePurchases(store), year);
}

export function declaration(store: LocalStore, period: { from: string; to: string }, w: Workshop) {
  return urssafDeclaration(bookInvoices(store.all('invoices')), period, {
    liberatoire: w.liberatoire,
    workshop: w,
    posSales: financePosSales(store.all('posSales')),
    ...(w.acre ? { acre: true } : {}),
    ...(w.activityStart ? { acreActivityStart: w.activityStart } : {}),
  });
}

/** CA encaissé HT de l'année jusqu'à aujourd'hui, puis situation vis-à-vis des plafonds et seuils. */
export function thresholds(store: LocalStore, year: number, w: Workshop) {
  const to = String(year) === isoDay().slice(0, 4) ? isoDay() : `${year}-12-31`;
  const ca = revenueByNature(bookInvoices(store.all('invoices')), `${year}-01-01`, to, 'cash', { workshop: w, posSales: financePosSales(store.all('posSales')) });
  const creationYear = w.activityStart ? Number(w.activityStart.slice(0, 4)) : undefined;
  return { ca, status: thresholdStatus(ca.salesCents, ca.servicesCents, year, creationYear ? { creationYear } : {}) };
}

// ------------------------------------------------------------------ exports CSV
const NATURE_FR = { sale: 'Vente', service: 'Prestation', mixed: 'Mixte' } as const;
const SOURCE_FR = { invoice: 'Facture', pos: 'Ticket de caisse' } as const;

export function recettesCsv(store: LocalStore, year: number, w: Pick<Workshop, 'vatRegime'>): string {
  const book = recettes(store, year, w);
  const cols: CsvColumn[] = [...RECETTES_CSV_COLUMNS, { key: 'source', header: 'Origine' }];
  return toAccountingCsv(book.rows.map((r) => ({ ...r, nature: NATURE_FR[r.nature], source: SOURCE_FR[r.source] })), cols);
}

export function purchasesCsv(store: LocalStore, year: number): string {
  return toAccountingCsv(purchases(store, year).rows.map((p) => ({ ...p })), PURCHASES_CSV_COLUMNS);
}

const INVOICE_COLUMNS: CsvColumn[] = [
  { key: 'number', header: 'Numéro' },
  { key: 'kind', header: 'Type' },
  { key: 'issuedAt', header: 'Date', type: 'date' },
  { key: 'dueAt', header: 'Échéance', type: 'date' },
  { key: 'client', header: 'Client' },
  { key: 'saleCents', header: 'Ventes HT', type: 'cents' },
  { key: 'serviceCents', header: 'Prestations HT', type: 'cents' },
  { key: 'htCents', header: 'Total HT', type: 'cents' },
  { key: 'vatCents', header: 'TVA', type: 'cents' },
  { key: 'ttcCents', header: 'Total TTC', type: 'cents' },
  { key: 'paidCents', header: 'Encaissé', type: 'cents' },
  { key: 'creditFor', header: 'Avoir sur' },
];

/** Journal des documents émis de l'année (factures, acomptes, avoirs), montants signés pour les avoirs. */
export function invoicesCsv(store: LocalStore, year: number, w: Pick<Workshop, 'vatRegime'>): string {
  const all = store.all('invoices');
  const rows = all
    .filter((r) => r.status !== 'draft' && r.kind !== 'quote' && r.issuedAt?.startsWith(String(year)))
    .sort((a, b) => (a.issuedAt ?? '').localeCompare(b.issuedAt ?? '') || (a.number ?? '').localeCompare(b.number ?? ''))
    .map((r) => {
      const t = totalsOf(r, w);
      const s = r.kind === 'credit_note' ? -1 : 1;
      return {
        number: r.number,
        kind: KIND_LABEL[r.kind],
        issuedAt: r.issuedAt,
        dueAt: r.dueAt,
        client: r.clientSnapshot?.name,
        saleCents: s * t.bySale.htCents,
        serviceCents: s * t.byService.htCents,
        htCents: s * t.htCents,
        vatCents: s * t.vatCents,
        ttcCents: s * t.ttcCents,
        paidCents: s * r.payments.reduce((x, p) => x + p.amountCents, 0),
        creditFor: r.creditFor ? all.find((x) => x.id === r.creditFor)?.number : '',
      };
    });
  return toAccountingCsv(rows, INVOICE_COLUMNS);
}

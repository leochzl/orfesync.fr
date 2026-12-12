/**
 * Devis, factures, avoirs, acomptes (phase 5) — adaptateur entre le schéma local (`InvoiceRecord`)
 * et `@orfesync/finance` (calculs, mentions, relances), et opérations d'écriture.
 *
 * Règles : un brouillon n'a pas de numéro ; le numéro est attribué À L'ÉMISSION (série de l'appareil) ;
 * un document émis est figé (client, atelier, mentions) et ne se modifie plus — correction par avoir.
 * Une ligne portant une pièce sort la pièce du stock (mouvement `sale`) et l'inscrit au livre de police
 * dans le MÊME lot que l'émission.
 */
import { format } from 'date-fns';
import {
  LEGAL_DISCLAIMER,
  addDays,
  balanceCents,
  invoiceTotals,
  legalMentions,
  lineTotalCents,
  missingLegalInfo,
  reminderSchedule,
  type Invoice,
  type InvoiceTotals,
  type LegalOptions,
  type PaymentMethod as FinanceMethod,
  type Workshop as FinanceWorkshop,
} from '@orfesync/finance';
import { OUTSIDE, WORKSHOP, pieceLocation, type PaymentMethod } from '@orfesync/stock';
import type { Client, InvoiceRecord, LocalStore, NewRecord, Workshop } from '@orfesync/db-local';
import { WORKSHOP_ID } from '@orfesync/db-local';
import { DEFAULT_WORKSHOP, workshopName } from './workshop';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { recordRegistry } from './registry';
import { nextInvoiceNumber } from './numbering';
import { addressLine, clientName, clientSnapshotOf } from './clients';

export type InvoiceKind = InvoiceRecord['kind'];
export type InvoiceLineRec = InvoiceRecord['lines'][number];

export const KIND_LABEL: Record<InvoiceKind, string> = { quote: 'Devis', invoice: 'Facture', credit_note: 'Avoir', deposit: 'Facture d’acompte' };
export const NATURE_LABEL = { sale: 'Vente de bijou', service: 'Prestation' } as const;
export const NATURE_HINT = { sale: 'Bijou vendu (création, pièce du stock)', service: 'Réparation, transformation, gravure, mise à taille…' } as const;
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'Espèces', card: 'Carte', transfer: 'Virement', cheque: 'Chèque', other: 'Autre' };

/** Total encaissé (ou remboursé pour un avoir). */
export const paidOf = (r: Pick<InvoiceRecord, 'payments'>) => r.payments.reduce((s, p) => s + p.amountCents, 0);

export const isoDay = (d: Date = new Date()) => format(d, 'yyyy-MM-dd');

// ------------------------------------------------------------------ adaptateur finance
export const toFinanceMethod = (m: PaymentMethod): FinanceMethod => (m === 'cheque' ? 'check' : m);

export function workshopOrDefault(store: LocalStore): Workshop {
  return { ...DEFAULT_WORKSHOP, ...(store.get('workshop', WORKSHOP_ID) ?? {}) } as Workshop;
}

export function financeWorkshop(w: Pick<Workshop, 'statut' | 'vatRegime' | 'raisonSociale' | 'nomCommercial' | 'siret' | 'tvaIntra' | 'address'>): FinanceWorkshop {
  const address = addressLine(w.address);
  return {
    statut: w.statut,
    vatRegime: w.vatRegime,
    raisonSociale: w.raisonSociale || w.nomCommercial || '',
    ...(w.siret ? { siret: w.siret } : {}),
    ...(w.tvaIntra ? { tvaIntra: w.tvaIntra } : {}),
    ...(address ? { address } : {}),
  };
}

/** Document local → document `@orfesync/finance`. `numbers` résout `creditFor` (id → numéro). */
export function toFinanceInvoice(rec: InvoiceRecord, numbers?: Map<string, string | undefined>, client?: Client): Invoice {
  const creditFor = rec.creditFor ? (numbers?.get(rec.creditFor) ?? rec.creditFor) : undefined;
  const name = rec.clientSnapshot?.name ?? (client ? clientName(client) : undefined);
  return {
    id: rec.id,
    kind: rec.kind,
    series: rec.series || 'A',
    ...(rec.number ? { number: rec.number } : {}),
    ...(rec.issuedAt ? { issuedAt: rec.issuedAt } : {}),
    ...(rec.dueAt ? { dueAt: rec.dueAt } : {}),
    ...(name ? { clientName: name } : {}),
    lines: rec.lines.map((l) => ({ ...l })),
    payments: rec.payments.map((p) => ({ at: p.at, amountCents: p.amountCents, method: toFinanceMethod(p.method) })),
    status: rec.status,
    ...(creditFor ? { creditFor } : {}),
    ...(rec.depositIds?.length ? { depositIds: rec.depositIds } : {}),
  };
}

/** Tous les documents (hors supprimés) convertis, avec résolution des numéros d'avoir. */
export function financeInvoices(records: readonly InvoiceRecord[]): Invoice[] {
  const numbers = new Map(records.map((r) => [r.id, r.number]));
  return records.filter((r) => !r.deletedAt).map((r) => toFinanceInvoice(r, numbers));
}

export function legalOptions(rec: InvoiceRecord, w: Workshop, client?: Client): LegalOptions {
  const b2b = rec.clientSnapshot?.b2b ?? client?.kind === 'b2b';
  return {
    b2b,
    ...(w.invoicing?.latePenaltyRatePct !== undefined ? { latePenaltyRatePct: w.invoicing.latePenaltyRatePct } : {}),
    at: rec.issuedAt ?? isoDay(),
  };
}

export function sellerSnapshotOf(w: Workshop): NonNullable<InvoiceRecord['sellerSnapshot']> {
  const address = addressLine(w.address);
  return {
    name: workshopName(w),
    ...(address ? { address } : {}),
    ...(w.siret ? { siret: w.siret } : {}),
    ...(w.tvaIntra ? { tvaIntra: w.tvaIntra } : {}),
    ...(w.email ? { email: w.email } : {}),
    ...(w.phone ? { phone: w.phone } : {}),
    ...(w.invoicing?.iban ? { iban: w.invoicing.iban } : {}),
    ...(w.invoicing?.bic ? { bic: w.invoicing.bic } : {}),
    ...(w.invoicing?.footer ? { footer: w.invoicing.footer } : {}),
  };
}

/** Mentions (générées) et informations manquantes pour un document, émis ou non. */
export function mentionsFor(store: LocalStore, rec: InvoiceRecord): { mentions: string[]; missing: string[]; disclaimer: string } {
  const w = workshopOrDefault(store);
  const client = store.get('clients', rec.clientId);
  const fin = toFinanceInvoice(rec, new Map(store.all('invoices').map((r) => [r.id, r.number])), client);
  const opts = legalOptions(rec, w, client);
  if (rec.status !== 'draft' && rec.mentions) return { mentions: rec.mentions, missing: [], disclaimer: LEGAL_DISCLAIMER };
  return { mentions: legalMentions(financeWorkshop(w), fin, opts), missing: missingLegalInfo(financeWorkshop(w), fin, opts), disclaimer: LEGAL_DISCLAIMER };
}

export function totalsOf(rec: Pick<InvoiceRecord, 'lines'>, w: Pick<Workshop, 'vatRegime'>): InvoiceTotals {
  return invoiceTotals({ lines: rec.lines }, w);
}

// ------------------------------------------------------------------ soldes et statuts
/** Avoirs émis se rapportant à ce document. */
export const creditNotesOf = (rec: InvoiceRecord, all: readonly InvoiceRecord[]) =>
  all.filter((x) => !x.deletedAt && x.kind === 'credit_note' && x.creditFor === rec.id && x.status !== 'draft' && x.status !== 'cancelled');

/** Factures d'acompte déduites (émises). */
export const depositsOf = (rec: InvoiceRecord, all: readonly InvoiceRecord[]) => all.filter((x) => (rec.depositIds ?? []).includes(x.id) && x.status !== 'draft');

/**
 * Reste dû TTC : total − acomptes déduits − paiements − avoirs non remboursés.
 * (Pour un avoir : reste à rembourser.)
 */
export function netBalance(rec: InvoiceRecord, all: readonly InvoiceRecord[], w: Pick<Workshop, 'vatRegime'>): number {
  const numbers = new Map(all.map((r) => [r.id, r.number]));
  const deposits = depositsOf(rec, all).map((d) => toFinanceInvoice(d, numbers));
  let bal = balanceCents(toFinanceInvoice(rec, numbers), { workshop: w, deposits });
  if (rec.kind === 'invoice' || rec.kind === 'deposit') {
    for (const cn of creditNotesOf(rec, all)) bal -= invoiceTotals(cn, w).ttcCents - paidOf(cn);
  }
  return bal;
}

export type DisplayStatus = 'draft' | 'quote' | 'quote_done' | 'unpaid' | 'partial' | 'overdue' | 'paid' | 'credited' | 'refund_due' | 'refunded' | 'cancelled';
export const STATUS_LABEL: Record<DisplayStatus, string> = {
  draft: 'Brouillon',
  quote: 'Devis envoyé',
  quote_done: 'Devis transformé',
  unpaid: 'À encaisser',
  partial: 'Payée en partie',
  overdue: 'En retard',
  paid: 'Payée',
  credited: 'Soldée par avoir',
  refund_due: 'À rembourser',
  refunded: 'Remboursé',
  cancelled: 'Annulée',
};
export const STATUS_TONE: Record<DisplayStatus, 'neutral' | 'primary' | 'success' | 'warning' | 'danger'> = {
  draft: 'neutral',
  quote: 'primary',
  quote_done: 'success',
  unpaid: 'warning',
  partial: 'warning',
  overdue: 'danger',
  paid: 'success',
  credited: 'success',
  refund_due: 'warning',
  refunded: 'success',
  cancelled: 'neutral',
};

export function displayStatus(rec: InvoiceRecord, all: readonly InvoiceRecord[], w: Pick<Workshop, 'vatRegime'>, today = isoDay()): DisplayStatus {
  if (rec.status === 'draft') return 'draft';
  if (rec.status === 'cancelled') return 'cancelled';
  if (rec.kind === 'quote') return all.some((x) => !x.deletedAt && x.quoteId === rec.id && x.kind === 'invoice') ? 'quote_done' : 'quote';
  const bal = netBalance(rec, all, w);
  if (rec.kind === 'credit_note') return bal <= 0 ? 'refunded' : 'refund_due';
  if (bal <= 0) return creditNotesOf(rec, all).length && paidOf(rec) === 0 ? 'credited' : 'paid';
  if (rec.dueAt && today > rec.dueAt) return 'overdue';
  return paidOf(rec) > 0 ? 'partial' : 'unpaid';
}

/**
 * Relance due aujourd'hui — règle unique, partagée par la fiche facture (« Relance n° … à envoyer ») et Ma journée
 * (« Relancer … ») : paliers à J+7, J+15 et J+30 après l'échéance (`DEFAULT_REMINDER_STEPS` de `@orfesync/finance`).
 * Une relance est due quand un palier est atteint et qu'elle n'a pas encore été envoyée ; une relance envoyée
 * après un palier le couvre (envoyée à J+20, la suivante attend J+30). `level` = numéro de la relance à envoyer.
 * Le statut « En retard » de la liste Factures, lui, s'affiche dès le lendemain de l'échéance (`displayStatus`).
 */
export function reminderDue(rec: InvoiceRecord, all: readonly InvoiceRecord[], w: Pick<Workshop, 'vatRegime'>, today = isoDay()) {
  if (netBalance(rec, all, w) <= 0) return null;
  const numbers = new Map(all.map((r) => [r.id, r.number]));
  const sent = rec.remindersSent ?? [];
  const r = reminderSchedule(toFinanceInvoice(rec, numbers), today, undefined, {
    workshop: w,
    deposits: depositsOf(rec, all).map((d) => toFinanceInvoice(d, numbers)),
    sentCount: sent.length,
  });
  if (!r) return null;
  const last = sent.length ? sent.reduce((a, b) => (a > b ? a : b)).slice(0, 10) : null;
  if (last && last >= r.dueOn) return null;
  return { ...r, level: sent.length + 1 };
}

// ------------------------------------------------------------------ brouillons
export type DraftLine = Omit<InvoiceLineRec, 'nature'> & { nature: InvoiceLineRec['nature'] | '' };
export interface InvoiceDraft {
  kind: InvoiceKind;
  clientId?: string;
  dueAt?: string;
  lines: DraftLine[];
  depositIds?: string[];
  orderId?: string;
  consignmentId?: string;
  creditFor?: string;
  quoteId?: string;
  note?: string;
}

/** Erreurs bloquantes avant enregistrement ou émission (en français). */
export function draftErrors(d: Pick<InvoiceDraft, 'kind' | 'clientId' | 'lines' | 'creditFor'>, forIssue = false): string[] {
  const out: string[] = [];
  if (!d.lines.length) out.push('Ajoutez au moins une ligne.');
  d.lines.forEach((l, i) => {
    if (!l.label.trim()) out.push(`Ligne ${i + 1} : désignation manquante.`);
    if (!l.nature) out.push(`Ligne ${i + 1} : choisissez la nature (vente de bijou ou prestation).`);
    if (!(l.qty > 0)) out.push(`Ligne ${i + 1} : quantité invalide.`);
    if (l.pieceId && !Number.isInteger(l.qty)) out.push(`Ligne ${i + 1} : une pièce se vend à l’unité (quantité entière).`);
    if (!Number.isInteger(l.unitPriceCents) || l.unitPriceCents < 0) out.push(`Ligne ${i + 1} : prix invalide.`);
  });
  if (forIssue && !d.clientId) out.push('Choisissez le client.');
  if (forIssue && d.kind === 'credit_note' && !d.creditFor) out.push('Un avoir se rapporte à une facture.');
  return out;
}

const cleanLines = (lines: DraftLine[]): InvoiceLineRec[] =>
  lines.map((l) => {
    const out: InvoiceLineRec = { label: l.label.trim(), nature: (l.nature || 'sale') as InvoiceLineRec['nature'], qty: l.qty, unitPriceCents: Math.round(l.unitPriceCents) };
    if (l.vatRatePct !== undefined) out.vatRatePct = l.vatRatePct;
    if (l.pieceId) out.pieceId = l.pieceId;
    if (l.weightMg) out.weightMg = l.weightMg;
    if (l.fineness) out.fineness = l.fineness;
    return out;
  });

/** Crée ou met à jour un brouillon (refusé sur un document émis). */
export async function saveDraft(store: LocalStore, id: string | undefined, d: InvoiceDraft): Promise<InvoiceRecord> {
  if (d.lines.some((l) => !l.nature)) throw new Error('Nature manquante sur une ligne.');
  const data = {
    kind: d.kind,
    clientId: d.clientId || undefined,
    dueAt: d.dueAt || undefined,
    lines: cleanLines(d.lines),
    depositIds: d.depositIds?.length ? d.depositIds : undefined,
    orderId: d.orderId || undefined,
    consignmentId: d.consignmentId || undefined,
    creditFor: d.creditFor || undefined,
    quoteId: d.quoteId || undefined,
    note: d.note?.trim() || undefined,
  };
  if (id) {
    const cur = store.get('invoices', id);
    if (!cur) throw new Error('Document introuvable.');
    if (cur.status !== 'draft') throw new Error('Document émis : il ne se modifie plus (faites un avoir).');
    return store.update('invoices', id, data);
  }
  let rec!: InvoiceRecord;
  await store.batch((b) => {
    rec = b.insert('invoices', { ...data, series: '', payments: [], status: 'draft' } as NewRecord<InvoiceRecord>);
    linkToOrder(b, store, rec);
  });
  return rec;
}

function linkToOrder(b: Parameters<Parameters<LocalStore['batch']>[0]>[0], store: LocalStore, rec: InvoiceRecord) {
  const order = rec.orderId ? store.get('orders', rec.orderId) : undefined;
  if (!order) return;
  if (rec.kind === 'quote' && !order.quoteId) b.update('orders', order.id, { quoteId: rec.id });
  else if (!order.invoiceIds.includes(rec.id)) b.update('orders', order.id, { invoiceIds: [...order.invoiceIds, rec.id] });
}

export async function deleteDraft(store: LocalStore, id: string) {
  const cur = store.get('invoices', id);
  if (!cur || cur.status !== 'draft') throw new Error('Seul un brouillon peut être supprimé.');
  const order = cur.orderId ? store.get('orders', cur.orderId) : undefined;
  await store.batch((b) => {
    b.update('invoices', id, { deletedAt: new Date().toISOString() });
    if (order) b.update('orders', order.id, { invoiceIds: order.invoiceIds.filter((x) => x !== id), ...(order.quoteId === id ? { quoteId: undefined } : {}) });
  });
}

// ------------------------------------------------------------------ émission
export interface IssuePlan {
  /** Pièces qui sortent du stock (facture) ou y reviennent (avoir). */
  stockLines: { pieceId: string; ref: string; label: string; from: string; to: string; qty: number }[];
  /** Pièces ignorées (déjà sorties, sans mouvement…), avec la raison. */
  skipped: string[];
  number: string;
}

/** Ce que l'émission va faire (aperçu avant confirmation : « rien d'irréversible sans aperçu »). */
export function planIssue(store: LocalStore, rec: InvoiceRecord, opts: { returnPieces?: boolean } = {}, at = new Date()): IssuePlan {
  const movs = journal(store);
  const stockLines: IssuePlan['stockLines'] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const line of rec.lines) {
    if (!line.pieceId) continue;
    const piece = store.get('pieces', line.pieceId);
    const ref = piece?.ref ?? 'pièce';
    if (seen.has(line.pieceId)) {
      skipped.push(`${ref} : présente sur plusieurs lignes, un seul mouvement.`);
      continue;
    }
    seen.add(line.pieceId);
    const loc = pieceLocation(movs, line.pieceId);
    const qty = Math.max(1, Math.round(line.qty));
    if (rec.kind === 'invoice') {
      if (!loc) skipped.push(`${ref} : aucun mouvement au journal (pièce jamais entrée en stock), pas de sortie écrite.`);
      else if (loc === OUTSIDE) skipped.push(`${ref} : déjà sortie du stock (vente déclarée, ticket de caisse…), pas de nouvelle sortie.`);
      else stockLines.push({ pieceId: line.pieceId, ref, label: line.label, from: loc, to: OUTSIDE, qty });
    } else if (rec.kind === 'credit_note' && opts.returnPieces) {
      if (loc === OUTSIDE) stockLines.push({ pieceId: line.pieceId, ref, label: line.label, from: OUTSIDE, to: WORKSHOP, qty });
      else skipped.push(`${ref} : n’est pas sortie du stock, pas de retour écrit.`);
    }
  }
  return { stockLines, skipped, number: nextInvoiceNumber(store, rec.kind, at).number };
}

/**
 * Émet un brouillon : numéro (série de l'appareil), date, échéance, copie figée du client et de l'atelier, mentions.
 * Facture : mouvement `sale` + livre de police pour chaque pièce encore en stock.
 * Avoir (option `returnPieces`) : contre-mouvement `return` + livre de police pour chaque pièce vendue.
 * Tout dans un seul lot.
 */
export async function issueDocument(store: LocalStore, id: string, opts: { returnPieces?: boolean } = {}, at = new Date()): Promise<{ number: string; skipped: string[] }> {
  const rec = store.get('invoices', id);
  if (!rec) throw new Error('Document introuvable.');
  if (rec.status !== 'draft') throw new Error('Document déjà émis.');
  const errors = draftErrors(rec, true);
  if (errors.length) throw new Error(errors.join(' '));
  const w = workshopOrDefault(store);
  const client = store.get('clients', rec.clientId);
  const { number, series } = nextInvoiceNumber(store, rec.kind, at);
  const issuedAt = isoDay(at);
  const dueAt =
    rec.dueAt ??
    (rec.kind === 'invoice' || rec.kind === 'deposit' ? addDays(issuedAt, w.invoicing?.paymentTermsDays ?? 30) : rec.kind === 'quote' ? addDays(issuedAt, 30) : undefined);
  const clientSnapshot = clientSnapshotOf(client);
  const frozen: InvoiceRecord = { ...rec, number, series, issuedAt, ...(dueAt ? { dueAt } : {}), ...(clientSnapshot ? { clientSnapshot } : {}) };
  const numbers = new Map(store.all('invoices').map((r) => [r.id, r.number]));
  const mentions = legalMentions(financeWorkshop(w), toFinanceInvoice(frozen, numbers, client), legalOptions(frozen, w, client));
  const plan = planIssue(store, rec, opts, at);
  const nowIso = at.toISOString();
  const counterparty = { kind: 'client' as const, name: clientSnapshot?.name ?? 'Client', ...(clientSnapshot?.address ? { address: addressLine(clientSnapshot.address) } : {}) };

  // Avoir : la facture d'origine est soldée si plus rien n'est dû.
  const original = rec.kind === 'credit_note' && rec.creditFor ? store.get('invoices', rec.creditFor) : undefined;
  const all = store.all('invoices');
  const originalPaid = original ? netBalance(original, all, w) - invoiceTotals(rec, w).ttcCents <= 0 : false;

  await store.batch((b) => {
    ensureBaseLocations(b, store);
    if (plan.stockLines.length) {
      const list = plan.stockLines.map((s) => {
        const piece = store.get('pieces', s.pieceId);
        const line = rec.lines.find((l) => l.pieceId === s.pieceId)!;
        const weightMg = line.weightMg ?? (piece?.realWeightMg ? piece.realWeightMg * s.qty : undefined);
        const fineness = line.fineness ?? piece?.fineness;
        return {
          nature: rec.kind === 'invoice' ? ('sale' as const) : ('return' as const),
          pieceId: s.pieceId,
          qty: s.qty,
          ...(weightMg ? { weightMg } : {}),
          ...(piece?.metal ? { metal: piece.metal } : {}),
          ...(fineness ? { fineness } : {}),
          fromLocationId: s.from,
          toLocationId: s.to,
          totalPriceCents: lineTotalCents(line),
          docType: 'invoice' as const,
          docId: rec.id,
          note: `${KIND_LABEL[rec.kind]} ${number}`,
        };
      });
      const written = writeMovements(b, list, nowIso);
      recordRegistry(
        b,
        store,
        written.map((movement) => {
          const piece = store.get('pieces', movement.pieceId);
          const line = rec.lines.find((l) => l.pieceId === movement.pieceId);
          return {
            movement,
            ctx: {
              designation: [line?.label ?? piece?.label ?? 'Pièce', piece?.ref ? `(${piece.ref})` : ''].filter(Boolean).join(' '),
              counterparty,
              ...(piece?.hallmarked ? { hallmarks: 'Poinçonnée' } : {}),
              docRef: number,
            },
          };
        }),
      );
    }
    b.update('invoices', id, {
      number,
      series,
      issuedAt,
      ...(dueAt ? { dueAt } : {}),
      ...(clientSnapshot ? { clientSnapshot } : {}),
      sellerSnapshot: sellerSnapshotOf(w),
      mentions,
      status: 'issued',
    });
    if (original && originalPaid && original.status === 'issued') b.update('invoices', original.id, { status: 'paid' });
    const order = rec.orderId ? store.get('orders', rec.orderId) : undefined;
    if (order && rec.kind !== 'quote' && !order.invoiceIds.includes(id)) b.update('orders', order.id, { invoiceIds: [...order.invoiceIds, id] });
  });
  return { number, skipped: plan.skipped };
}

// ------------------------------------------------------------------ paiements, envois
export async function recordPayment(store: LocalStore, id: string, p: { at: string; amountCents: number; method: PaymentMethod }) {
  const rec = store.get('invoices', id);
  if (!rec || rec.status === 'draft' || rec.kind === 'quote') throw new Error('Paiement possible seulement sur un document émis.');
  if (!(p.amountCents > 0)) throw new Error('Montant invalide.');
  const next = { ...rec, payments: [...rec.payments, p] };
  const w = workshopOrDefault(store);
  const bal = netBalance(next, store.all('invoices').map((x) => (x.id === id ? next : x)), w);
  await store.update('invoices', id, { payments: next.payments, status: bal <= 0 ? 'paid' : 'issued' });
}

export async function removePayment(store: LocalStore, id: string, index: number) {
  const rec = store.get('invoices', id);
  if (!rec) return;
  const payments = rec.payments.filter((_, i) => i !== index);
  const next = { ...rec, payments };
  const bal = netBalance(next, store.all('invoices').map((x) => (x.id === id ? next : x)), workshopOrDefault(store));
  await store.update('invoices', id, { payments, status: bal <= 0 ? 'paid' : 'issued' });
}

export async function markSent(store: LocalStore, id: string, what: 'document' | 'reminder') {
  const rec = store.get('invoices', id);
  if (!rec) return;
  const now = new Date().toISOString();
  await store.update('invoices', id, what === 'document' ? { sentAt: now } : { remindersSent: [...(rec.remindersSent ?? []), now] });
}

// ------------------------------------------------------------------ documents dérivés
/** Avoir (brouillon) reprenant les lignes de la facture : à ajuster avant émission. */
export async function draftCreditNote(store: LocalStore, invoiceId: string): Promise<InvoiceRecord> {
  const inv = store.get('invoices', invoiceId);
  if (!inv || inv.status === 'draft' || (inv.kind !== 'invoice' && inv.kind !== 'deposit')) throw new Error('Un avoir se fait sur une facture émise.');
  return saveDraft(store, undefined, { kind: 'credit_note', clientId: inv.clientId, creditFor: inv.id, orderId: inv.orderId, lines: inv.lines.map((l) => ({ ...l })) });
}

/** Facture (brouillon) depuis un devis accepté, avec déduction des acomptes déjà facturés. */
export async function invoiceFromQuote(store: LocalStore, quoteId: string): Promise<InvoiceRecord> {
  const q = store.get('invoices', quoteId);
  if (!q || q.kind !== 'quote') throw new Error('Devis introuvable.');
  const deposits = store
    .all('invoices')
    .filter((d) => d.kind === 'deposit' && d.status !== 'draft' && d.status !== 'cancelled' && (d.quoteId === quoteId || (q.orderId && d.orderId === q.orderId)));
  return saveDraft(store, undefined, { kind: 'invoice', clientId: q.clientId, orderId: q.orderId, quoteId, depositIds: deposits.map((d) => d.id), lines: q.lines.map((l) => ({ ...l })) });
}

/** Facture d'acompte (brouillon) : un pourcentage du devis. */
export async function depositFromQuote(store: LocalStore, quoteId: string, pct: number): Promise<InvoiceRecord> {
  const q = store.get('invoices', quoteId);
  if (!q || q.kind !== 'quote') throw new Error('Devis introuvable.');
  const w = workshopOrDefault(store);
  const t = invoiceTotals(q, w);
  const nature = t.byService.htCents > t.bySale.htCents ? 'service' : 'sale';
  return saveDraft(store, undefined, {
    kind: 'deposit',
    clientId: q.clientId,
    orderId: q.orderId,
    quoteId,
    lines: [{ label: `Acompte de ${pct} % sur le devis ${q.number ?? ''}`.trim(), nature, qty: 1, unitPriceCents: Math.round((t.htCents * pct) / 100) }],
  });
}

// ------------------------------------------------------------------ données d'impression
export interface DocPrintData {
  kind: InvoiceKind;
  title: string;
  number: string;
  draft: boolean;
  issuedAt: string;
  dueAt?: string;
  dueLabel: string;
  seller: NonNullable<InvoiceRecord['sellerSnapshot']>;
  hallmark?: string;
  client?: { name: string; address?: string; siret?: string; tvaIntra?: string; email?: string };
  lines: { label: string; detail?: string; nature: string; qty: number; unitCents: number; totalCents: number; vatPct?: number }[];
  vatRegime: Workshop['vatRegime'];
  totals: InvoiceTotals;
  deductions: { label: string; cents: number }[];
  paidCents: number;
  balanceCents: number;
  mentions: string[];
  creditForNumber?: string;
  note?: string;
  /** Identité visuelle des documents (logo, accent, mention OrfèSync) : réglages actuels de l'atelier. */
  branding?: Workshop['branding'];
  /** Destinataire professionnel (boutique, bijoutier) ou règlement de dépôt : bandeau « Propulsé par OrfèSync ». */
  pro?: boolean;
}

export function printData(store: LocalStore, rec: InvoiceRecord): DocPrintData {
  const w = workshopOrDefault(store);
  const all = store.all('invoices');
  const client = store.get('clients', rec.clientId);
  const snap = rec.clientSnapshot ?? clientSnapshotOf(client);
  const vat: Pick<Workshop, 'vatRegime'> = { vatRegime: w.vatRegime };
  const pieces = new Map(store.all('pieces').map((p) => [p.id, p]));
  const deposits = depositsOf(rec, all);
  const { mentions } = mentionsFor(store, rec);
  const hm = w.hallmark?.letters || w.hallmark?.symbol ? `Poinçon de maître : ${[w.hallmark?.symbol, w.hallmark?.letters].filter(Boolean).join(' ')}` : undefined;
  return {
    kind: rec.kind,
    title: KIND_LABEL[rec.kind],
    number: rec.number ?? 'BROUILLON',
    draft: rec.status === 'draft',
    issuedAt: rec.issuedAt ?? isoDay(),
    ...(rec.dueAt ? { dueAt: rec.dueAt } : {}),
    dueLabel: rec.kind === 'quote' ? 'Valable jusqu’au' : 'Échéance',
    seller: rec.sellerSnapshot ?? sellerSnapshotOf(w),
    ...(hm && w.preciousMetals ? { hallmark: hm } : {}),
    ...(snap
      ? {
          client: {
            name: snap.name,
            ...(snap.address ? { address: addressLine(snap.address) } : {}),
            ...(snap.siret ? { siret: snap.siret } : {}),
            ...(snap.tvaIntra ? { tvaIntra: snap.tvaIntra } : {}),
            ...(snap.email ? { email: snap.email } : {}),
          },
        }
      : {}),
    lines: rec.lines.map((l) => {
      const p = l.pieceId ? pieces.get(l.pieceId) : undefined;
      const detail = [p?.ref ? `Réf. ${p.ref}` : '', l.fineness ? `${l.fineness} ‰` : '', l.weightMg ? `${(l.weightMg / 1000).toFixed(2).replace('.', ',')} g` : ''].filter(Boolean).join(' · ');
      return {
        label: l.label,
        ...(detail ? { detail } : {}),
        nature: NATURE_LABEL[l.nature],
        qty: l.qty,
        unitCents: l.unitPriceCents,
        totalCents: lineTotalCents(l),
        ...(w.vatRegime === 'assujetti' ? { vatPct: l.vatRatePct ?? 20 } : {}),
      };
    }),
    vatRegime: w.vatRegime,
    totals: invoiceTotals(rec, vat),
    deductions: deposits.map((d) => ({ label: `Acompte ${d.number ?? ''}`.trim(), cents: invoiceTotals(d, vat).ttcCents })),
    paidCents: paidOf(rec),
    balanceCents: rec.kind === 'quote' ? invoiceTotals(rec, vat).ttcCents : netBalance(rec, all, vat),
    mentions,
    ...(rec.creditFor ? { creditForNumber: store.get('invoices', rec.creditFor)?.number } : {}),
    ...(rec.note ? { note: rec.note } : {}),
    ...(w.branding ? { branding: w.branding } : {}),
    ...(snap?.b2b || rec.consignmentId || client?.kind === 'b2b' ? { pro: true } : {}),
  };
}

/**
 * Annule une suppression de brouillon (`deleteDraft`) : le brouillon revient, rattaché à sa commande.
 * `cur` = le brouillon lu AVANT la suppression (le magasin ne relit pas les lignes supprimées).
 */
export async function restoreDraft(store: LocalStore, cur: InvoiceRecord) {
  const id = cur.id;
  const order = cur.orderId ? store.get('orders', cur.orderId) : undefined;
  await store.batch((b) => {
    b.update('invoices', id, { deletedAt: undefined } as Partial<InvoiceRecord>);
    if (!order) return;
    if (cur.kind === 'quote') {
      if (!order.quoteId) b.update('orders', order.id, { quoteId: id });
    } else if (!order.invoiceIds.includes(id)) b.update('orders', order.id, { invoiceIds: [...order.invoiceIds, id] });
  });
}

// ------------------------------------------------------------------ listes (docs/13_ERGONOMIE.md §4)
export interface InvoiceSummary {
  status: DisplayStatus;
  /** Total TTC du document (positif, y compris pour un avoir). */
  totalCents: number;
  /** Reste dû (facture, acompte) ou à rembourser (avoir) ; 0 pour un brouillon ou un devis. */
  balanceCents: number;
  /** Encaissé (ou remboursé pour un avoir). */
  paidCents: number;
}

/**
 * Statut, total et reste dû de tous les documents en un seul passage : mêmes règles que `displayStatus` et
 * `netBalance`, mais sans reparcourir toute la liste pour chaque document (listes Factures, Clients, Commandes).
 */
export function invoiceSummaries(all: readonly InvoiceRecord[], w: Pick<Workshop, 'vatRegime'>, today = isoDay()): Map<string, InvoiceSummary> {
  const numbers = new Map(all.map((r) => [r.id, r.number]));
  const byId = new Map(all.map((r) => [r.id, r]));
  const credits = new Map<string, InvoiceRecord[]>();
  const quoteDone = new Set<string>();
  for (const x of all) {
    if (x.deletedAt) continue;
    if (x.kind === 'credit_note' && x.creditFor && x.status !== 'draft' && x.status !== 'cancelled') credits.set(x.creditFor, [...(credits.get(x.creditFor) ?? []), x]);
    if (x.kind === 'invoice' && x.quoteId) quoteDone.add(x.quoteId);
  }
  const out = new Map<string, InvoiceSummary>();
  for (const rec of all) {
    const totalCents = invoiceTotals({ lines: rec.lines }, w).ttcCents;
    const paidCents = paidOf(rec);
    let balance = 0;
    let status: DisplayStatus;
    if (rec.status === 'draft') status = 'draft';
    else if (rec.status === 'cancelled') status = 'cancelled';
    else if (rec.kind === 'quote') status = quoteDone.has(rec.id) ? 'quote_done' : 'quote';
    else {
      const deposits = [...new Set(rec.depositIds ?? [])]
        .map((id) => byId.get(id))
        .filter((d): d is InvoiceRecord => !!d && d.status !== 'draft')
        .map((d) => toFinanceInvoice(d, numbers));
      balance = balanceCents(toFinanceInvoice(rec, numbers), { workshop: w, deposits });
      const cns = rec.kind === 'invoice' || rec.kind === 'deposit' ? (credits.get(rec.id) ?? []) : [];
      for (const cn of cns) balance -= invoiceTotals(cn, w).ttcCents - paidOf(cn);
      if (rec.kind === 'credit_note') status = balance <= 0 ? 'refunded' : 'refund_due';
      else if (balance <= 0) status = cns.length && paidCents === 0 ? 'credited' : 'paid';
      else if (rec.dueAt && today > rec.dueAt) status = 'overdue';
      else status = paidCents > 0 ? 'partial' : 'unpaid';
    }
    out.set(rec.id, { status, totalCents, balanceCents: balance, paidCents });
  }
  return out;
}

/** Jours de retard d'une échéance (0 si pas encore échue). */
export function daysLate(dueAt: string | undefined, today = isoDay()): number {
  if (!dueAt || today <= dueAt) return 0;
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${dueAt.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

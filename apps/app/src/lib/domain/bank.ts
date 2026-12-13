/**
 * Relevé bancaire côté app (docs/12_RELEVE_BANCAIRE.md) : import des opérations (sans doublon), contexte de
 * rapprochement tiré de la base locale, validation et annulation d'une proposition. La logique pure est dans
 * `@orfesync/finance` (bank.ts).
 */
import type { BankLine, LocalStore } from '@orfesync/db-local';
import { fingerprints, proposeBankMatches, resolveBankLink, type BankLinkedDoc, type BankProposal, type MatchContext, type StatementLine } from '@orfesync/finance';
import { clientName } from './clients';
import { netBalance, recordPayment, removePayment, workshopOrDefault } from './invoices';
import { openStandStatements, settleStatement, unsettleStatement } from './stand';

export async function importStatement(store: LocalStore, parsed: StatementLine[]): Promise<{ added: number; skipped: number; lastDate?: string }> {
  const known = new Set(store.all('bankLines').filter((l) => !l.deletedAt).map((l) => l.fingerprint));
  const prints = fingerprints(parsed);
  const fresh = parsed.map((l, i) => ({ ...l, fingerprint: prints[i]! })).filter((l) => !known.has(l.fingerprint));
  if (fresh.length) await store.insertMany('bankLines', fresh.map((l) => ({ date: l.date, label: l.label, amountCents: l.amountCents, fingerprint: l.fingerprint, status: 'new' as const })));
  const lastDate = fresh.reduce<string | undefined>((m, l) => (!m || l.date > m ? l.date : m), undefined);
  return { added: fresh.length, skipped: parsed.length - fresh.length, lastDate };
}

const TABLE_OF: Record<BankLinkedDoc, 'invoices' | 'expenses' | 'purchases'> = { invoice: 'invoices', expense: 'expenses', purchase: 'purchases' };

/**
 * Opérations du relevé telles qu'on les lit (non supprimées) : une opération rapprochée d'une dépense, d'un achat ou
 * d'une facture supprimés depuis se lit « à traiter ». Calcul à la lecture (rien n'est écrit) : l'« Annuler » de la
 * suppression retrouve le rapprochement, et la synchro entre appareils ne peut pas laisser d'état contradictoire.
 * Une cible pas encore reçue (synchro en cours) n'est pas considérée comme supprimée.
 */
export function liveBankLines(store: LocalStore, lines: BankLine[] = store.all('bankLines')): BankLine[] {
  const isDeleted = (kind: BankLinkedDoc, id: string) => store.isDeleted(TABLE_OF[kind], id);
  return lines.filter((l) => !l.deletedAt).map((l) => resolveBankLink(l, isDeleted));
}

export function matchContext(store: LocalStore): MatchContext {
  const all = store.all('invoices').filter((i) => !i.deletedAt);
  const w = workshopOrDefault(store);
  const clients = new Map(store.all('clients').map((c) => [c.id, c]));
  const linked = new Set(liveBankLines(store).filter((l) => l.status === 'matched').flatMap((l) => [l.expenseId, l.purchaseId]).filter(Boolean) as string[]);
  const parties = new Map(store.all('counterparties').map((c) => [c.id, c]));
  return {
    invoices: all
      .filter((i) => (i.kind === 'invoice' || i.kind === 'deposit') && i.status === 'issued' && i.number)
      .map((i) => ({ id: i.id, number: i.number!, clientName: i.clientSnapshot?.name ?? clientName(clients.get(i.clientId ?? '')), remainingCents: netBalance(i, all, w), issuedAt: i.issuedAt ?? '' }))
      .filter((i) => i.remainingCents > 0),
    expenses: store.all('expenses').filter((e) => !e.deletedAt && !linked.has(e.id)).map((e) => ({ id: e.id, date: e.date, amountCents: e.amountCents, supplier: e.supplier })),
    purchases: store.all('purchases')
      .filter((p) => !p.deletedAt && !p.cancelledAt && p.kind !== 'client_material' && p.totalCents > 0 && !linked.has(p.id))
      .map((p) => ({ id: p.id, date: p.at.slice(0, 10), amountCents: p.totalCents, supplier: parties.get(p.counterpartyId)?.name ?? '', number: p.number })),
    stand: openStandStatements(store),
  };
}

/** Propositions pour les opérations encore à traiter. */
export function proposals(store: LocalStore, lines: BankLine[]): Map<string, BankProposal> {
  return proposeBankMatches(lines.filter((l) => l.status === 'new' && !l.deletedAt), matchContext(store));
}

const KIND_OF: Record<BankProposal['kind'], BankLine['matchKind']> = {
  invoice: 'invoice', expense: 'expense', purchase: 'purchase', payout: 'eshop_payout', new_expense: 'expense', urssaf: 'urssaf', internal: 'personal', stand: 'stand_payout',
};

const CLEARED = { invoiceId: undefined, expenseId: undefined, purchaseId: undefined, paymentAt: undefined, standRef: undefined } as const;

/** Valide une proposition (sauf `new_expense`, qui passe par la saisie de la dépense puis `linkExpense`). */
export async function applyProposal(store: LocalStore, line: BankLine, p: BankProposal) {
  switch (p.kind) {
    case 'invoice':
      await recordPayment(store, p.invoiceId, { at: line.date, amountCents: line.amountCents, method: 'transfer' });
      return store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: 'invoice', invoiceId: p.invoiceId, paymentAt: line.date });
    case 'expense':
      return store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: 'expense', expenseId: p.expenseId });
    case 'purchase':
      return store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: 'purchase', purchaseId: p.purchaseId });
    case 'payout':
      return store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: p.source === 'eshop' ? 'eshop_payout' : 'card_payout' });
    case 'stand': {
      // Reversement à une partenaire (ou remboursement reçu) : ni dépense ni recette ; le relevé du stand passe « réglé ».
      const [fairId, partnerId] = p.ref.split(':');
      if (fairId && partnerId) await settleStatement(store, fairId, partnerId, { date: line.date, method: 'transfer' });
      return store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: p.direction === 'payout' ? 'stand_payout' : 'stand_refund', standRef: p.ref });
    }
    case 'urssaf':
    case 'internal':
      return store.update('bankLines', line.id, { ...CLEARED, status: 'ignored', matchKind: KIND_OF[p.kind] });
    case 'new_expense':
      throw new Error('Saisissez la dépense d’abord.');
  }
}

export const linkExpense = (store: LocalStore, line: BankLine, expenseId: string) => store.update('bankLines', line.id, { ...CLEARED, status: 'matched', matchKind: 'expense', expenseId });
export const linkInvoice = (store: LocalStore, line: BankLine, invoiceId: string) => applyProposal(store, line, { kind: 'invoice', invoiceId, sure: false });
export const ignoreLine = (store: LocalStore, line: BankLine, kind: 'personal' | 'urssaf' | 'other' = 'personal') => store.update('bankLines', line.id, { ...CLEARED, status: 'ignored', matchKind: kind });

/** Remet l'opération « à traiter ». Le paiement que le rapprochement avait enregistré sur la facture est retiré ; une dépense créée reste. */
export async function undoLine(store: LocalStore, line: BankLine) {
  if (line.matchKind === 'invoice' && line.invoiceId && line.paymentAt) {
    const inv = store.get('invoices', line.invoiceId);
    const idx = inv?.payments.findIndex((p) => p.at === line.paymentAt && p.amountCents === line.amountCents && p.method === 'transfer') ?? -1;
    if (inv && idx >= 0) await removePayment(store, inv.id, idx);
  }
  if (line.standRef) {
    const [fairId, partnerId] = line.standRef.split(':');
    if (fairId && partnerId) await unsettleStatement(store, fairId, partnerId);
  }
  return store.update('bankLines', line.id, { status: 'new', matchKind: undefined, invoiceId: undefined, expenseId: undefined, purchaseId: undefined, paymentAt: undefined, standRef: undefined });
}

/** Opérations à traiter (pour Ma journée, l'onglet Relevé), rapprochements orphelins compris. */
export const pendingCount = (store: LocalStore, lines?: BankLine[]) => liveBankLines(store, lines).filter((l) => l.status === 'new').length;

/**
 * Fournisseurs et vendeurs particuliers (contreparties des achats) : docs/13_ERGONOMIE.md §7.
 * Modifier une fiche ne touche jamais le livre de police : chaque écriture garde une copie figée de la contrepartie.
 */
import { norm } from '@orfesync/import';
import type { Counterparty, Expense, LocalStore, Purchase } from '@orfesync/db-local';

/** Contreparties gérées dans cet écran (les clientes et boutiques ont leurs fiches clients). */
export type PartyKind = 'supplier' | 'individual';
export const PARTY_KIND_LABEL: Record<PartyKind, string> = { supplier: 'Fournisseur', individual: 'Vendeur particulier' };

export interface PartyStats {
  purchases: number;
  /** Achats non annulés. */
  totalCents: number;
  lastAt?: string;
  /** Dépenses saisies à son nom (hors dépenses nées d'un achat, déjà comptées). */
  expenses: number;
  expenseCents: number;
}

export const partyName = (c: Pick<Counterparty, 'name' | 'firstName'>) => [c.firstName, c.name].filter(Boolean).join(' ');

/** Une passe sur les achats et les dépenses, indépendante de la recherche et des filtres. */
export function partyStats(parties: readonly Counterparty[], purchases: readonly Purchase[], expenses: readonly Expense[]): Map<string, PartyStats> {
  const out = new Map<string, PartyStats>(parties.map((c) => [c.id, { purchases: 0, totalCents: 0, expenses: 0, expenseCents: 0 }]));
  for (const p of purchases) {
    const s = out.get(p.counterpartyId);
    if (!s) continue;
    s.purchases++;
    if (!p.cancelledAt) s.totalCents += p.totalCents;
    if (!s.lastAt || p.at > s.lastAt) s.lastAt = p.at;
  }
  const byName = new Map<string, string>();
  for (const c of parties) if (c.kind === 'supplier' && !byName.has(norm(c.name))) byName.set(norm(c.name), c.id);
  for (const e of expenses) {
    if (e.purchaseId || !e.supplier) continue;
    const id = byName.get(norm(e.supplier));
    const s = id ? out.get(id) : undefined;
    if (!s) continue;
    s.expenses++;
    s.expenseCents += e.amountCents;
    if (!s.lastAt || e.date > s.lastAt) s.lastAt = e.date;
  }
  return out;
}

export type PartyInput = Pick<Counterparty, 'name'> & Partial<Pick<Counterparty, 'firstName' | 'email' | 'phone' | 'address' | 'idDocument'>>;

const clean = (input: PartyInput) => ({
  ...input,
  name: input.name.trim(),
  firstName: input.firstName?.trim() || undefined,
  email: input.email?.trim() || undefined,
  phone: input.phone?.trim() || undefined,
});

export async function createParty(store: LocalStore, kind: PartyKind, input: PartyInput): Promise<string> {
  if (!input.name.trim()) throw new Error('Indiquez le nom.');
  const rec = await store.insert('counterparties', { kind, ...clean(input) });
  return rec.id;
}

export async function updateParty(store: LocalStore, id: string, input: PartyInput) {
  if (!input.name.trim()) throw new Error('Indiquez le nom.');
  return store.update('counterparties', id, clean(input));
}

/** Pourquoi la fiche ne peut pas être supprimée (undefined : elle peut l'être, avec « Annuler »). */
export function partyDeleteBlock(store: LocalStore, id: string): string | undefined {
  const n = store.all('purchases').filter((p) => p.counterpartyId === id).length;
  if (n) return `${n} achat${n > 1 ? 's y sont rattachés' : ' y est rattaché'} (journal et livre de police) : la fiche reste`;
  if (store.all('movements').some((m) => m.counterpartyId === id)) return 'des mouvements du journal y sont rattachés : la fiche reste';
  return undefined;
}

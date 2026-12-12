import type { Address, Client, InvoiceRecord, LocalStore, NewRecord, Order } from '@orfesync/db-local';
import type { InvoiceSummary } from './invoices';

/** « Camille Durand » (particulier) ou raison sociale (boutique). */
export const clientName = (c?: Pick<Client, 'name' | 'firstName'> | null) => (c ? [c.firstName, c.name].filter(Boolean).join(' ') || 'Sans nom' : '');

export const addressLine = (a?: Address) => [a?.line1, a?.line2, [a?.postalCode, a?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');

export type ClientDraft = Omit<NewRecord<Client>, 'id'>;

export const EMPTY_CLIENT: ClientDraft = { kind: 'b2c', name: '' };

export async function saveClient(store: LocalStore, id: string | undefined, data: Partial<Client>): Promise<Client> {
  const clean = { ...data, name: (data.name ?? '').trim() };
  if (!clean.name) throw new Error('Le nom est obligatoire.');
  if (id) return store.update('clients', id, clean);
  return store.insert('clients', { ...EMPTY_CLIENT, ...clean } as NewRecord<Client>);
}

/** Copie figée du client pour un document émis. */
export function clientSnapshotOf(c: Client | undefined): NonNullable<InvoiceRecord['clientSnapshot']> | undefined {
  if (!c) return undefined;
  return {
    name: clientName(c),
    ...(c.address && addressLine(c.address) ? { address: c.address } : {}),
    ...(c.siret ? { siret: c.siret } : {}),
    ...(c.tvaIntra ? { tvaIntra: c.tvaIntra } : {}),
    ...(c.email ? { email: c.email } : {}),
    b2b: c.kind === 'b2b',
  };
}

/** Normalise une liste de tours de doigt saisie « 52, 54 ½ ». */
export const parseRingSizes = (s: string) => s.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);

// ------------------------------------------------------------------ liste des clients (docs/13_ERGONOMIE.md)
export interface ClientActivity {
  /** Reste dû sur les factures et acomptes émis. */
  dueCents: number;
  /** Au moins une facture en retard. */
  overdue: boolean;
  /** Total facturé (factures − avoirs, émis). */
  spentCents: number;
  /** Date de la dernière facture émise (yyyy-MM-dd). */
  lastPurchaseAt?: string;
  openOrders: number;
  readyOrders: number;
  /** Commandes en cours ou prêtes dont la date promise est passée. */
  lateOrders: number;
  /** Devis envoyés, pas encore transformés en facture. */
  pendingQuotes: number;
  docs: number;
}

const EMPTY_ACTIVITY: ClientActivity = { dueCents: 0, overdue: false, spentCents: 0, openOrders: 0, readyOrders: 0, lateOrders: 0, pendingQuotes: 0, docs: 0 };

/**
 * Activité de chaque client en un seul passage sur les documents et commandes (`summaries` = `invoiceSummaries`).
 * Clé : id du client. Un client absent de la carte n'a ni document ni commande.
 */
export function clientActivity(invoices: readonly InvoiceRecord[], orders: readonly Order[], summaries: ReadonlyMap<string, InvoiceSummary>, today: string): Map<string, ClientActivity> {
  const m = new Map<string, ClientActivity>();
  const get = (id: string) => {
    let a = m.get(id);
    if (!a) m.set(id, (a = { ...EMPTY_ACTIVITY }));
    return a;
  };
  for (const r of invoices) {
    if (r.deletedAt || !r.clientId || r.status === 'draft' || r.status === 'cancelled') continue;
    const s = summaries.get(r.id);
    if (!s) continue;
    const a = get(r.clientId);
    a.docs++;
    if (r.kind === 'invoice' || r.kind === 'deposit') {
      a.dueCents += Math.max(0, s.balanceCents);
      if (s.status === 'overdue') a.overdue = true;
    }
    if (r.kind === 'invoice') {
      a.spentCents += s.totalCents;
      if (r.issuedAt && (!a.lastPurchaseAt || r.issuedAt > a.lastPurchaseAt)) a.lastPurchaseAt = r.issuedAt.slice(0, 10);
    }
    if (r.kind === 'credit_note') a.spentCents -= s.totalCents;
    if (r.kind === 'quote' && s.status === 'quote') a.pendingQuotes++;
  }
  for (const o of orders) {
    if (o.deletedAt || (o.status !== 'open' && o.status !== 'ready')) continue;
    const a = get(o.clientId);
    if (o.status === 'open') a.openOrders++;
    else a.readyOrders++;
    if (o.dueDate && o.dueDate < today) a.lateOrders++;
  }
  return m;
}

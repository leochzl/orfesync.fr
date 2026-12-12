/**
 * Commandes (création, sur-mesure, transformation, réparation) — phase 5.
 * La matière de la cliente entre par un achat « matière cliente » (`/achats/nouveau?type=cliente`, phase 2) :
 * mouvements `client_material_in`, propriété de la cliente. À la livraison, elle est restituée ou intégrée
 * à la pièce : mouvement `client_material_out` + livre de police, dans le même lot.
 */
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import type { InvoiceRecord, LocalStore, MovementRecord, NewRecord, Order, Purchase } from '@orfesync/db-local';
import type { InvoiceSummary } from './invoices';
import { counterpartySnapshot, recordRegistry } from './registry';
import { ensureBaseLocations, journal, writeMovements } from './journal';
import { nextDocNumber } from './numbering';

export type OrderType = Order['type'];
export type OrderStatus = Order['status'];

export const ORDER_TYPE_LABEL: Record<OrderType, string> = { creation: 'Création', custom: 'Sur-mesure', transformation: 'Transformation', repair: 'Réparation' };
export const ORDER_TYPE_HINT: Record<OrderType, string> = {
  creation: 'Une pièce de vos collections, faite pour elle',
  custom: 'Une pièce unique dessinée avec la cliente',
  transformation: 'Ses bijoux ou son métal deviennent une nouvelle pièce',
  repair: 'Soudure, mise à taille, sertissage, chaîne cassée…',
};
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = { open: 'En cours', ready: 'Prête', delivered: 'Livrée', cancelled: 'Annulée' };
export const ORDER_STATUS_TONE: Record<OrderStatus, 'primary' | 'warning' | 'success' | 'neutral'> = { open: 'primary', ready: 'warning', delivered: 'success', cancelled: 'neutral' };

/** Commande encore à l'atelier (en cours ou prête à remettre). */
export const isActiveOrder = (o: Pick<Order, 'status'>) => o.status === 'open' || o.status === 'ready';

export interface OrderProgress {
  done: number;
  total: number;
  /** Prochaine étape à faire. */
  next?: string;
  /** Jours avant la date promise (négatif = en retard) ; absent sans date ou une fois livrée / annulée. */
  daysLeft?: number;
  late: boolean;
}

/** Avancement d'une commande et écart à la date promise (`today` = yyyy-MM-dd). */
export function orderProgress(o: Pick<Order, 'steps' | 'status' | 'dueDate'>, today: string): OrderProgress {
  const done = o.steps.filter((s) => s.done).length;
  const next = o.steps.find((s) => !s.done)?.label;
  const daysLeft = o.dueDate && isActiveOrder(o) ? Math.round((Date.parse(`${o.dueDate.slice(0, 10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : undefined;
  return { done, total: o.steps.length, ...(next ? { next } : {}), ...(daysLeft !== undefined ? { daysLeft } : {}), late: daysLeft !== undefined && daysLeft < 0 };
}

/** « dans 3 j », « aujourd'hui », « 2 j de retard ». */
export function dueLabel(daysLeft: number | undefined): string {
  if (daysLeft === undefined) return '';
  if (daysLeft === 0) return 'aujourd’hui';
  if (daysLeft === 1) return 'demain';
  return daysLeft > 0 ? `dans ${daysLeft} j` : `${-daysLeft} j de retard`;
}

/**
 * Reste à encaisser par commande : factures et acomptes émis rattachés (`orderId` ou `invoiceIds`).
 * `summaries` = `invoiceSummaries` (un seul passage).
 */
export function orderBalances(orders: readonly Order[], invoices: readonly InvoiceRecord[], summaries: ReadonlyMap<string, InvoiceSummary>): Map<string, number> {
  const owner = new Map<string, string>();
  for (const o of orders) for (const id of o.invoiceIds) owner.set(id, o.id);
  const out = new Map<string, number>();
  for (const r of invoices) {
    if (r.deletedAt || (r.kind !== 'invoice' && r.kind !== 'deposit') || r.status === 'draft' || r.status === 'cancelled') continue;
    const oid = r.orderId ?? owner.get(r.id);
    const bal = summaries.get(r.id)?.balanceCents ?? 0;
    if (oid && bal > 0) out.set(oid, (out.get(oid) ?? 0) + bal);
  }
  return out;
}

/** Étapes proposées par type (modifiables commande par commande). */
export const DEFAULT_STEPS: Record<OrderType, string[]> = {
  creation: ['Commande confirmée', 'Fabrication', 'Finitions', 'Livraison'],
  custom: ['Rendez-vous et mesures', 'Dessin validé', 'Devis accepté', 'Acompte reçu', 'Fabrication', 'Essayage', 'Finitions', 'Livraison'],
  transformation: ['Réception de la matière', 'Dessin validé', 'Devis accepté', 'Fonte et préparation', 'Fabrication', 'Finitions', 'Restitution et livraison'],
  repair: ['Diagnostic', 'Devis accepté', 'Réparation', 'Livraison'],
};

export const newSteps = (t: OrderType): Order['steps'] => DEFAULT_STEPS[t].map((label) => ({ label, done: false }));

export async function createOrder(store: LocalStore, data: { clientId: string; type: OrderType; title: string; dueDate?: string; notes?: string }): Promise<Order> {
  if (!data.clientId) throw new Error('Choisissez la cliente ou le client.');
  if (!data.title.trim()) throw new Error('Donnez un titre à la commande.');
  return store.insert('orders', {
    number: nextDocNumber(store, 'CMD'),
    clientId: data.clientId,
    type: data.type,
    title: data.title.trim(),
    steps: newSteps(data.type),
    invoiceIds: [],
    photoBlobIds: [],
    status: 'open',
    ...(data.dueDate ? { dueDate: data.dueDate } : {}),
    ...(data.notes?.trim() ? { notes: data.notes.trim() } : {}),
  } as NewRecord<Order>);
}

/** Coche / décoche une étape ; « prête » quand toutes les étapes sauf la livraison sont faites. */
export async function toggleStep(store: LocalStore, order: Order, index: number) {
  const steps = order.steps.map((s, i) => (i === index ? { label: s.label, done: !s.done, ...(!s.done ? { at: new Date().toISOString() } : {}) } : s));
  const allButLast = steps.slice(0, -1).every((s) => s.done);
  const status: OrderStatus = order.status === 'open' && allButLast && steps.length > 1 ? 'ready' : order.status === 'ready' && !allButLast ? 'open' : order.status;
  await store.update('orders', order.id, { steps, status });
}

/** Achats « matière cliente » rattachés à la commande. */
export function clientMaterialPurchases(store: LocalStore, order: Order): Purchase[] {
  return store.all('purchases').filter((p) => p.kind === 'client_material' && (p.orderId === order.id || p.id === order.clientMaterialPurchaseId));
}

export interface ClientMaterialLine {
  purchase: Purchase;
  inMovement: MovementRecord;
  /** Poids reçu et poids encore à l'atelier (mg). */
  receivedMg: number;
  remainingMg: number;
}

/** Matière de la cliente encore à l'atelier pour cette commande (reçue − restituée / intégrée). */
export function clientMaterialBalance(store: LocalStore, order: Order): ClientMaterialLine[] {
  const movs = journal(store);
  const keyOf = (m: MovementRecord) => `${m.materialId ?? ''}|${m.counterpartyId ?? ''}`;
  // Poids déjà restitué / intégré pour cette commande, par matière et cliente, réparti sur les réceptions dans l'ordre.
  const given = new Map<string, number>();
  for (const x of movs) if (x.nature === 'client_material_out' && x.docId === order.id) given.set(keyOf(x), (given.get(keyOf(x)) ?? 0) + (x.weightMg ?? x.qty));
  const out: ClientMaterialLine[] = [];
  for (const p of clientMaterialPurchases(store, order)) {
    for (const m of movs.filter((x) => p.movementIds.includes(x.id) && x.nature === 'client_material_in' && !x.reverses)) {
      const received = m.weightMg ?? m.qty;
      const left = given.get(keyOf(m)) ?? 0;
      const used = Math.min(left, received);
      given.set(keyOf(m), left - used);
      out.push({ purchase: p, inMovement: m, receivedMg: received, remainingMg: received - used });
    }
  }
  return out;
}

/**
 * Restitution ou intégration de la matière cliente : mouvement `client_material_out` (atelier → hors stock)
 * et écriture au livre de police (sortie), dans le même lot.
 */
export async function releaseClientMaterial(store: LocalStore, order: Order, line: ClientMaterialLine, weightMg: number, how: 'returned' | 'integrated') {
  if (!Number.isInteger(weightMg) || weightMg <= 0) throw new Error('Poids invalide.');
  if (weightMg > line.remainingMg) throw new Error('Plus que le poids encore à l’atelier.');
  const m = line.inMovement;
  const cp = store.get('counterparties', m.counterpartyId);
  const material = m.materialId ? store.get('materials', m.materialId) : undefined;
  const unitIsMg = !material || material.unit === 'mg';
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    const [mv] = writeMovements(b, [
      {
        nature: 'client_material_out',
        ...(m.materialId ? { materialId: m.materialId } : {}),
        qty: unitIsMg ? weightMg : 1,
        weightMg,
        ...(m.metal ? { metal: m.metal } : {}),
        ...(m.fineness ? { fineness: m.fineness } : {}),
        fromLocationId: m.toLocationId || WORKSHOP,
        toLocationId: OUTSIDE,
        ...(m.counterpartyId ? { counterpartyId: m.counterpartyId } : {}),
        clientOwned: true,
        docType: 'order',
        docId: order.id,
        note: how === 'returned' ? `Restituée à la cliente — commande ${order.number}` : `Intégrée à la pièce livrée — commande ${order.number}`,
      },
    ]);
    recordRegistry(b, store, [
      {
        movement: mv!,
        ctx: {
          designation: `${material?.name ?? 'Matière cliente'} — ${how === 'returned' ? 'restitution' : 'intégrée à la pièce livrée'}`,
          counterparty: counterpartySnapshot(cp),
          docRef: order.number,
        },
      },
    ]);
  });
}

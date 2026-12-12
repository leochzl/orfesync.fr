import { isPrecious, type Fineness, type Metal, type Mg } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, type MovementNature, type PaymentMethod } from '@orfesync/stock';
import { checkIndividualPurchase, paramsAt, type DraftContext } from '@orfesync/registry';
import type { Counterparty, Id, Purchase } from '@orfesync/db-local';
import { db } from '../data';
import { ensureBaseLocations, writeMovements, type NewMovement } from './journal';
import { counterpartySnapshot, recordRegistry } from './registry';
import { nextDocNumber } from './numbering';
import { ensureMetalMaterial, reverseInBatch } from './materials';

/**
 * Achats & récupérations (docs/4_UI_UX.md §5.3, docs/6_REGISTRES_LEGAUX.md §3) :
 * un achat = document + mouvements + écritures du livre de police + vendeur + signature, en un seul lot atomique.
 */

export type PurchaseKind = Purchase['kind'];
export type CounterpartyInput = Omit<Counterparty, 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'deviceId' | 'deletedAt'>;

export interface PurchaseLineInput {
  designation: string;
  /** Achat fournisseur : matière existante. Particulier / cliente : matière « vieux bijoux » du métal et du titre, trouvée ou créée. */
  materialId?: Id;
  metal?: Metal;
  fineness?: Fineness;
  weightMg?: Mg;
  /** Quantité dans l'unité de la matière (mg pour un métal : égal au poids). */
  qty?: number;
  priceCents: number;
  hallmarks?: string;
}

export interface PurchaseInput {
  kind: PurchaseKind;
  /** Contrepartie existante (mise à jour avec `counterparty` si fourni) ou nouvelle. */
  counterpartyId?: Id;
  counterparty?: CounterpartyInput;
  lines: PurchaseLineInput[];
  payment?: { method: PaymentMethod; ref?: string };
  signatureDataUrl?: string | null;
  photoBlobIds?: Id[];
  supplierRef?: string;
  note?: string;
  at?: string;
  /** Matière cliente reçue pour une commande. */
  orderId?: Id;
}

const NATURE: Record<PurchaseKind, MovementNature> = { supplier: 'purchase', individual: 'purchase_individual', client_material: 'client_material_in' };
export const PURCHASE_KIND_LABEL: Record<PurchaseKind, string> = { supplier: 'Fournisseur', individual: 'Particulier', client_material: 'Matière cliente' };
export const PURCHASE_TYPE_PARAM: Record<string, PurchaseKind> = { fournisseur: 'supplier', particulier: 'individual', cliente: 'client_material' };
const CP_KIND: Record<PurchaseKind, Counterparty['kind']> = { supplier: 'supplier', individual: 'individual', client_material: 'client' };

/** Contrôles avant enregistrement (messages en français). Avertissements de paiement non bloquants exclus. */
export function purchaseErrors(input: PurchaseInput): string[] {
  const e: string[] = [];
  const cp = input.counterparty;
  if (!input.counterpartyId && !cp?.name?.trim()) e.push(input.kind === 'supplier' ? 'Indiquez le fournisseur.' : input.kind === 'individual' ? 'Indiquez le nom du vendeur.' : 'Indiquez la cliente.');
  if (input.kind === 'individual') {
    if (!cp?.address?.line1?.trim() || !cp.address.city?.trim()) e.push('Adresse du vendeur obligatoire (livre de police).');
    if (!cp?.idDocument?.number?.trim()) e.push('Numéro de la pièce d’identité obligatoire.');
    if (!cp?.idPhotoBlobId) e.push('Photographiez la pièce d’identité.');
    if (!input.signatureDataUrl) e.push('Faites signer le vendeur.');
    if (!input.payment) e.push('Choisissez le mode de paiement.');
  }
  if (!input.lines.length) e.push('Ajoutez au moins une ligne.');
  input.lines.forEach((l, i) => {
    const n = input.lines.length > 1 ? ` (ligne ${i + 1})` : '';
    if (!l.designation.trim()) e.push(`Désignation manquante${n}.`);
    if (input.kind === 'supplier') {
      if (!l.materialId) e.push(`Choisissez la matière${n}.`);
      if (!l.qty || l.qty <= 0) e.push(`Quantité manquante${n}.`);
    } else {
      if (!l.metal) e.push(`Métal manquant${n}.`);
      if (isPrecious(l.metal) && !l.fineness) e.push(`Titre manquant${n}.`);
      if (!l.weightMg || l.weightMg <= 0) e.push(`Pesée manquante${n}.`);
    }
    if (!Number.isInteger(l.priceCents) || l.priceCents < 0) e.push(`Prix invalide${n}.`);
  });
  if (input.kind === 'individual' && input.payment) {
    const total = input.lines.reduce((s, l) => s + (l.priceCents || 0), 0);
    for (const w of checkIndividualPurchase({ amountCents: total, method: input.payment.method }, paramsAt((input.at ?? new Date().toISOString()).slice(0, 10)))) if (w.blocking) e.push(w.message);
  }
  return e;
}

/** Enregistre l'achat. Renvoie l'id du document (reçu). */
export async function savePurchase(input: PurchaseInput): Promise<string> {
  const errors = purchaseErrors(input);
  if (errors.length) throw new Error(errors.join(' '));
  const store = db();
  const at = input.at ?? new Date().toISOString();
  const number = nextDocNumber(store, 'ACH', new Date(at));
  let purchaseId = '';
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    purchaseId = b.newId();

    // Contrepartie : nouvelle, ou mise à jour (adresse, pièce d'identité) de l'existante.
    let cp: Counterparty;
    if (input.counterpartyId) {
      const cur = store.get('counterparties', input.counterpartyId);
      if (!cur) throw new Error('Contrepartie introuvable.');
      cp = input.counterparty ? b.update('counterparties', cur.id, { ...input.counterparty, kind: cur.kind }) : cur;
    } else {
      cp = b.insert('counterparties', { ...(input.counterparty as CounterpartyInput), kind: CP_KIND[input.kind], name: input.counterparty!.name.trim() });
    }
    const snapshot = counterpartySnapshot(cp);

    const cache = new Map<string, string>();
    const nature = NATURE[input.kind];
    const lines: Purchase['lines'] = [];
    const drafts: NewMovement[] = [];
    for (const l of input.lines) {
      let materialId: string;
      let metal = l.metal;
      let fineness = l.fineness;
      let qty: number;
      let weightMg = l.weightMg;
      if (input.kind === 'supplier') {
        const mat = store.get('materials', l.materialId);
        if (!mat) throw new Error('Matière introuvable.');
        materialId = mat.id;
        metal = mat.metal;
        fineness = mat.fineness;
        qty = l.qty!;
        weightMg = mat.unit === 'mg' ? qty : l.weightMg;
      } else {
        materialId = ensureMetalMaterial(b, store, l.metal!, l.fineness, 'scrap', cache);
        qty = l.weightMg!;
      }
      lines.push({ designation: l.designation.trim(), materialId, metal, fineness, weightMg, qty, priceCents: l.priceCents, ...(l.hallmarks?.trim() ? { hallmarks: l.hallmarks.trim() } : {}) });
      drafts.push({
        nature, materialId, qty, weightMg, metal, fineness, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, counterpartyId: cp.id,
        totalPriceCents: input.kind === 'client_material' ? undefined : l.priceCents,
        payment: input.kind === 'client_material' ? undefined : input.payment,
        docType: 'purchase', docId: purchaseId, at,
        ...(input.kind === 'client_material' ? { clientOwned: true } : {}),
        note: l.designation.trim(),
      });
    }
    const movements = writeMovements(b, drafts, at);
    recordRegistry(b, store, movements.map((movement, i): { movement: typeof movement; ctx: DraftContext } => ({
      movement,
      ctx: { designation: lines[i]!.designation, counterparty: snapshot, hallmarks: lines[i]!.hallmarks, docRef: number },
    })));

    let signatureBlobId: string | undefined;
    if (input.signatureDataUrl) {
      const data = input.signatureDataUrl;
      signatureBlobId = b.insert('blobs', { mime: data.slice(5, data.indexOf(';')), name: `signature-${number}.png`, size: Math.round((data.length * 3) / 4), data }).id;
    }

    b.insert('purchases', {
      id: purchaseId, kind: input.kind, number, at, counterpartyId: cp.id, lines,
      totalCents: lines.reduce((s, l) => s + l.priceCents, 0),
      ...(input.payment && input.kind !== 'client_material' ? { payment: input.payment } : {}),
      ...(signatureBlobId ? { signatureBlobId } : {}),
      photoBlobIds: input.photoBlobIds ?? [],
      movementIds: movements.map((m) => m.id),
      ...(input.supplierRef?.trim() ? { supplierRef: input.supplierRef.trim() } : {}),
      ...(input.orderId ? { orderId: input.orderId } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    });
    if (input.orderId && input.kind === 'client_material' && store.get('orders', input.orderId)) b.update('orders', input.orderId, { clientMaterialPurchaseId: purchaseId });
  });
  return purchaseId;
}

/** Annule un achat : contre-mouvements + contre-écritures, le document reste visible avec la mention « annulé ». */
export async function cancelPurchase(id: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error('Indiquez le motif de l’annulation.');
  const store = db();
  const p = store.get('purchases', id);
  if (!p) throw new Error('Achat introuvable.');
  if (p.cancelledAt) throw new Error('Cet achat est déjà annulé.');
  await store.batch((b) => {
    reverseInBatch(b, store, p.movementIds, reason);
    b.update('purchases', id, { cancelledAt: new Date().toISOString(), cancelReason: reason.trim() });
  });
}

/**
 * Ajoute des photos des objets à un achat déjà enregistré (photo oubliée au moment de l'achat).
 * Ajout seulement : une photo déjà jointe ne se retire pas d'un document émis.
 */
export async function addPurchasePhotos(id: string, blobIds: Id[]): Promise<void> {
  const store = db();
  const p = store.get('purchases', id);
  if (!p) throw new Error('Achat introuvable.');
  const next = [...(p.photoBlobIds ?? [])];
  for (const b of blobIds) if (!next.includes(b)) next.push(b);
  if (next.length === (p.photoBlobIds?.length ?? 0)) return;
  await store.update('purchases', id, { photoBlobIds: next });
}

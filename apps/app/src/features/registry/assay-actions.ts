import { WORKSHOP } from '@orfesync/stock';
import type { CounterpartySnapshot } from '@orfesync/registry';
import type { BatchWriter, LocalStore, Piece } from '@orfesync/db-local';
import { db, workshopOf } from '@/lib/data';
import { ensureBaseLocations, writeMovements } from '@/lib/domain/journal';
import { recordRegistry } from '@/lib/domain/registry';
import { nextDocNumber } from '@/lib/domain/numbering';

/**
 * Envois au bureau de garantie (docs/6_REGISTRES_LEGAUX.md §4), version simple :
 * envoi = `assay_out` atelier → bureau de garantie par pièce ; réception = `assay_in` + pièce poinçonnée.
 * Les deux entrent au livre de police (livraison / réception).
 */
export const ASSAY_LOCATION = 'assay_office';

function ensureAssayLocation(b: BatchWriter, store: LocalStore) {
  if (!store.get('locations', ASSAY_LOCATION)) b.insert('locations', { id: ASSAY_LOCATION, kind: 'assay_office', name: workshopOf(store)?.assayOffice || 'Bureau de garantie', active: true });
}

function assaySnapshot(store: LocalStore): CounterpartySnapshot {
  return { kind: 'assay_office', name: workshopOf(store)?.assayOffice || 'Bureau de garantie' };
}

const designation = (p: Piece) => `${p.ref} — ${p.label}`;

export async function sendToAssay(pieceIds: string[], sentAt: string): Promise<string> {
  if (!pieceIds.length) throw new Error('Choisissez au moins une pièce.');
  const store = db();
  const pieces = pieceIds.map((id) => store.get('pieces', id)).filter((p): p is Piece => !!p);
  const number = nextDocNumber(store, 'ENV', new Date(sentAt));
  let id = '';
  const at = sentAt === new Date().toISOString().slice(0, 10) ? new Date().toISOString() : `${sentAt}T12:00:00.000Z`;
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    ensureAssayLocation(b, store);
    id = b.newId();
    const movements = writeMovements(b, pieces.map((p) => ({
      nature: 'assay_out' as const, pieceId: p.id, qty: 1, weightMg: p.realWeightMg, metal: p.metal, fineness: p.fineness,
      fromLocationId: WORKSHOP, toLocationId: ASSAY_LOCATION, docType: 'assay' as const, docId: id, at,
    })), at);
    const snap = assaySnapshot(store);
    recordRegistry(b, store, movements.map((movement, i) => ({ movement, ctx: { designation: designation(pieces[i]!), counterparty: snap, docRef: number } })));
    b.insert('assayShipments', { id, number, sentAt, pieceIds: pieces.map((p) => p.id), status: 'sent' });
  });
  return id;
}

export async function receiveFromAssay(shipmentId: string, receivedAt: string, feesCents: number | undefined): Promise<void> {
  const store = db();
  const s = store.get('assayShipments', shipmentId);
  if (!s) throw new Error('Envoi introuvable.');
  if (s.status === 'received') throw new Error('Envoi déjà réceptionné.');
  const pieces = s.pieceIds.map((id) => store.get('pieces', id)).filter((p): p is Piece => !!p);
  const at = receivedAt === new Date().toISOString().slice(0, 10) ? new Date().toISOString() : `${receivedAt}T12:00:00.000Z`;
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    ensureAssayLocation(b, store);
    const movements = writeMovements(b, pieces.map((p) => ({
      nature: 'assay_in' as const, pieceId: p.id, qty: 1, weightMg: p.realWeightMg, metal: p.metal, fineness: p.fineness,
      fromLocationId: ASSAY_LOCATION, toLocationId: WORKSHOP, docType: 'assay' as const, docId: s.id, at,
    })), at);
    const snap = assaySnapshot(store);
    recordRegistry(b, store, movements.map((movement, i) => ({ movement, ctx: { designation: designation(pieces[i]!), counterparty: snap, docRef: s.number } })));
    for (const p of pieces) b.update('pieces', p.id, { hallmarked: true });
    b.update('assayShipments', s.id, { status: 'received', receivedAt, ...(feesCents ? { feesCents } : {}) });
  });
}


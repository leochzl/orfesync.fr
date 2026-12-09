import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP, pieceLocation } from '@orfesync/stock';
import { checkContinuity } from '@orfesync/finance';
import { verifyChain } from '@orfesync/registry';
import { useData } from '@/lib/data';
import { ensureBaseLocations, journal, writeMovements } from '@/lib/domain/journal';
import { registryEntries } from '@/lib/domain/registry';
import { saveWorkshop } from '@/lib/domain/workshop';
import { saveClient } from '@/lib/domain/clients';
import {
  depositFromQuote,
  displayStatus,
  draftCreditNote,
  invoiceFromQuote,
  issueDocument,
  mentionsFor,
  netBalance,
  recordPayment,
  saveDraft,
  workshopOrDefault,
} from '@/lib/domain/invoices';
import { clientMaterialBalance, createOrder, releaseClientMaterial } from '@/lib/domain/orders';
import { declaration, invoicesCsv, purchases, recettes, recettesCsv } from '@/lib/domain/accounting';
import { normalizePayload } from '@/lib/domain/outbox';

let store: LocalStore;
let n = 0;
const AT = new Date('2026-12-09T10:00:00Z');

beforeEach(async () => {
  store = await LocalStore.open(`test-phase56-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' });
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', siret: '12345678900012', address: { line1: '3 rue des Orfèvres', postalCode: '13001', city: 'Marseille' }, preciousMetals: true });
});

async function pieceInStock(ref = 'BG-26A-0001') {
  const p = await store.insert('pieces', { ref, label: 'Bague jonc', metal: 'ag', fineness: 925, realWeightMg: 4200, pricePublicCents: 12000, priceProCents: 6000, hallmarked: false, photoBlobIds: [] });
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty: 1, weightMg: 4200, metal: 'ag', fineness: 925, fromLocationId: OUTSIDE, toLocationId: WORKSHOP }], '2026-01-05T09:00:00Z');
  });
  return p;
}

describe('factures (phase 5)', () => {
  it('numérote à l’émission seulement, en continu par série', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Durand', firstName: 'Camille' });
    const d1 = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Mise à taille', nature: 'service', qty: 1, unitPriceCents: 3500 }] });
    const d2 = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Gravure', nature: 'service', qty: 1, unitPriceCents: 2000 }] });
    expect(store.get('invoices', d1.id)!.number).toBeUndefined();
    expect((await issueDocument(store, d2.id, {}, AT)).number).toBe('F-A-2026-0001');
    expect((await issueDocument(store, d1.id, {}, AT)).number).toBe('F-A-2026-0002');
    const issued = store.get('invoices', d1.id)!;
    expect(issued.clientSnapshot?.name).toBe('Camille Durand');
    expect(issued.dueAt).toBe('2027-01-08');
    await expect(saveDraft(store, d1.id, { kind: 'invoice', lines: [] })).rejects.toThrow(/émis/);
    expect(checkContinuity(store.all('invoices').map((i) => i.number!)).ok).toBe(true);
  });

  it('exige la nature de chaque ligne', async () => {
    await expect(saveDraft(store, undefined, { kind: 'invoice', lines: [{ label: 'Bague', nature: '', qty: 1, unitPriceCents: 100 }] })).rejects.toThrow(/Nature/);
  });

  it('mentions selon le statut et la TVA, manques signalés', async () => {
    const shop = await saveClient(store, undefined, { kind: 'b2b', name: 'Boutique Sel' });
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: shop.id, lines: [{ label: 'Bague', nature: 'sale', qty: 1, unitPriceCents: 6000 }] });
    const m = mentionsFor(store, store.get('invoices', d.id)!);
    expect(m.mentions).toContain('TVA non applicable, art. 293 B du CGI');
    expect(m.mentions.some((x) => x.startsWith('Atelier des Lices EI'))).toBe(true);
    expect(m.mentions.some((x) => x.includes('Indemnité forfaitaire'))).toBe(true);
    expect(m.missing).toContain('Date d\'échéance non renseignée (client professionnel).');
  });

  it('vend une pièce : mouvement de sortie et livre de police dans le même lot', async () => {
    const p = await pieceInStock();
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Martin' });
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Bague jonc', nature: 'sale', qty: 1, unitPriceCents: 12000, pieceId: p.id, weightMg: 4200, fineness: 925 }] });
    await issueDocument(store, d.id, {}, AT);
    expect(pieceLocation(journal(store), p.id)).toBe(OUTSIDE);
    const sale = journal(store).find((m) => m.nature === 'sale')!;
    expect(sale.docId).toBe(d.id);
    const reg = registryEntries(store);
    expect(reg.at(-1)!.direction).toBe('out');
    expect(reg.at(-1)!.counterparty.name).toBe('Martin');
    expect(verifyChain(reg)).toEqual({ ok: true });

    // Avoir avec retour : contre-mouvement, la facture d'origine est soldée.
    const cn = await draftCreditNote(store, d.id);
    const r = await issueDocument(store, cn.id, { returnPieces: true }, AT);
    expect(r.number).toBe('AV-A-2026-0001');
    expect(pieceLocation(journal(store), p.id)).toBe(WORKSHOP);
    expect(store.get('invoices', d.id)!.status).toBe('paid');
    const w = workshopOrDefault(store);
    expect(displayStatus(store.get('invoices', d.id)!, store.all('invoices'), w)).toBe('credited');
    expect(registryEntries(store).at(-1)!.direction).toBe('in');
  });

  it('ne ressort pas une pièce déjà vendue (ticket, dépôt)', async () => {
    const p = await pieceInStock();
    await store.batch((b) => { writeMovements(b, [{ nature: 'sale', pieceId: p.id, qty: 1, fromLocationId: WORKSHOP, toLocationId: OUTSIDE }], '2026-06-01T09:00:00Z'); });
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Martin' });
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Bague', nature: 'sale', qty: 1, unitPriceCents: 12000, pieceId: p.id }] });
    const r = await issueDocument(store, d.id, {}, AT);
    expect(r.skipped[0]).toMatch(/déjà sortie/);
    expect(journal(store).filter((m) => m.nature === 'sale')).toHaveLength(1);
  });

  it('devis → acompte → facture de solde', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Petit' });
    const q = await saveDraft(store, undefined, { kind: 'quote', clientId: c.id, lines: [{ label: 'Chevalière or 750', nature: 'sale', qty: 1, unitPriceCents: 100000 }] });
    expect((await issueDocument(store, q.id, {}, AT)).number).toBe('DV-A-2026-0001');
    const dep = await depositFromQuote(store, q.id, 30);
    await issueDocument(store, dep.id, {}, AT);
    await recordPayment(store, dep.id, { at: '2026-12-09', amountCents: 30000, method: 'transfer' });
    const inv = await invoiceFromQuote(store, q.id);
    expect(inv.depositIds).toEqual([dep.id]);
    await issueDocument(store, inv.id, {}, AT);
    const w = workshopOrDefault(store);
    expect(netBalance(store.get('invoices', inv.id)!, store.all('invoices'), w)).toBe(70000);
    await recordPayment(store, inv.id, { at: '2026-12-20', amountCents: 70000, method: 'card' });
    expect(store.get('invoices', inv.id)!.status).toBe('paid');
    const book = recettes(store, 2026, w);
    expect(book.totalCents).toBe(100000);
  });
});

describe('matière cliente (transformation)', () => {
  it('restitue la matière : sortie au journal et au livre de police', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Roux', firstName: 'Léa' });
    const cp = await store.insert('counterparties', { kind: 'client', name: 'Roux', firstName: 'Léa', clientId: c.id });
    const mat = await store.insert('materials', { kind: 'metal', name: 'Or 750 — matière cliente', metal: 'au', fineness: 750, unit: 'mg' });
    const order = await createOrder(store, { clientId: c.id, type: 'transformation', title: 'Chevalière' });
    let movId = '';
    await store.batch((b) => {
      ensureBaseLocations(b, store);
      const [m] = writeMovements(b, [{ nature: 'client_material_in', materialId: mat.id, qty: 8000, weightMg: 8000, metal: 'au', fineness: 750, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, counterpartyId: cp.id, clientOwned: true }]);
      movId = m!.id;
      b.insert('purchases', { kind: 'client_material', number: 'ACH-A-2026-0001', at: AT.toISOString(), counterpartyId: cp.id, lines: [{ designation: 'Bague de famille', materialId: mat.id, qty: 8000, weightMg: 8000, priceCents: 0 }], totalCents: 0, movementIds: [m!.id], orderId: order.id });
    });
    const [line] = clientMaterialBalance(store, order);
    expect(line!.inMovement.id).toBe(movId);
    expect(line!.remainingMg).toBe(8000);
    await releaseClientMaterial(store, order, line!, 7600, 'integrated');
    expect(clientMaterialBalance(store, order)[0]!.remainingMg).toBe(400);
    const out = journal(store).find((m) => m.nature === 'client_material_out')!;
    expect(out.clientOwned).toBe(true);
    expect(registryEntries(store).at(-1)!.direction).toBe('out');
    await expect(releaseClientMaterial(store, order, clientMaterialBalance(store, order)[0]!, 500, 'returned')).rejects.toThrow();
    // Un achat « matière cliente » n'entre pas au registre des achats.
    expect(purchases(store, 2026).rows).toHaveLength(0);
  });
});

describe('compta (phase 6)', () => {
  it('recettes = paiements + tickets (remise déduite), URSSAF ventes / prestations', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Blanc' });
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Bague', nature: 'sale', qty: 1, unitPriceCents: 20000 }, { label: 'Gravure', nature: 'service', qty: 1, unitPriceCents: 5000 }] });
    await issueDocument(store, d.id, {}, AT);
    await recordPayment(store, d.id, { at: '2026-11-15', amountCents: 25000, method: 'cheque' });
    await store.insert('posSales', { number: 'TIC-A-2026-0001', at: '2026-11-20T15:00:00Z', lines: [{ pieceId: 'x', label: 'Boucles', priceCents: 6000 }], discountCents: 1000, totalCents: 5000, method: 'cash', movementIds: [] });
    const w = workshopOrDefault(store);
    const book = recettes(store, 2026, w);
    expect(book.totalCents).toBe(30000);
    expect(book.servicesCents).toBe(5000);
    const decl = declaration(store, { from: '2026-10-01', to: '2026-12-31' }, w);
    expect(decl.salesCents).toBe(25000);
    expect(decl.servicesCents).toBe(5000);
    expect(decl.warnings[0]).toMatch(/experte-comptable/);
    const csv = recettesCsv(store, 2026, w);
    expect(csv).toContain('Chèque');
    expect(csv).toContain('Ticket de caisse');
    expect(invoicesCsv(store, 2026, w)).toContain('F-A-2026-0001');
  });
});

describe('file d’envoi', () => {
  it('accepte le format texte de la caisse', () => {
    const p = normalizePayload({ template: 'pos_receipt', posSaleId: 't1', to: 'a@b.fr', subject: 'Ticket', text: 'Atelier\nTicket 1\n\nTotal … 50 €' });
    expect(p).toMatchObject({ template: 'receipt', to: 'a@b.fr', ref: { table: 'posSales', id: 't1' } });
    expect(p.paragraphs).toEqual(['Atelier', 'Ticket 1', 'Total … 50 €']);
  });
});

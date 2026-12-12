import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP, pieceLocation } from '@orfesync/stock';
import { verifyChain } from '@orfesync/registry';
import { useData } from '@/lib/data';
import { ensureBaseLocations, journal, writeMovements } from '@/lib/domain/journal';
import { createFair, fairPieceIds, fairReport, packPieces, validateFairReturn } from '@/lib/domain/fairs';
import { cancelBlocker, cancelPosSale, canSell, daySummary, localDay, planCancelPosSale, recordPosSale } from '@/lib/domain/pos';
import { registryEntries } from '@/lib/domain/registry';
import { recettes } from '@/lib/domain/accounting';
import { saveWorkshop } from '@/lib/domain/workshop';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-pos-cancel-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' } as never);
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', preciousMetals: true });
});

async function newPiece(ref: string, extra: Record<string, unknown> = {}) {
  const p = await store.insert('pieces', { ref, label: 'Bague Lien', pricePublicCents: 12_000, priceProCents: 6_000, hallmarked: true, photoBlobIds: [], ...extra } as never);
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty: 1, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, at: '2026-12-01T10:00:00Z' }]);
  });
  return p;
}

async function fairWithSale() {
  const gold = await newPiece('LIC-26A-0001', { metal: 'au', fineness: 750, realWeightMg: 3_200 });
  const fantasy = await newPiece('LIC-26A-0002', { label: 'Boucles laiton', pricePublicCents: 4_000 });
  const fairId = await createFair(store, { name: 'Marché de Noël', startDate: '2026-12-10', endDate: '2026-12-14' });
  await packPieces(store, fairId, [gold.id, fantasy.id]);
  const sale = await recordPosSale(store, { fairId, lines: [{ pieceId: gold.id, priceCents: 12_000 }, { pieceId: fantasy.id, priceCents: 4_000 }], discountCents: 1_000, method: 'card' });
  return { gold, fantasy, fairId, sale };
}

describe('annulation d’un ticket de caisse', () => {
  it('pièces revenues au lot, contre-écriture, ticket annulé, totaux du salon et recettes corrigés', async () => {
    const { gold, fantasy, fairId, sale } = await fairWithSale();
    const fair = () => store.get('fairs', fairId)!;
    const other = await newPiece('LIC-26A-0003', { label: 'Jonc', pricePublicCents: 5_000 });
    await packPieces(store, fairId, [other.id]);
    await recordPosSale(store, { fairId, lines: [{ pieceId: other.id, priceCents: 5_000 }], discountCents: 0, method: 'cash' });

    expect(fairReport(store, fair())).toMatchObject({ revenueCents: 20_000, count: 3 });
    const registryBefore = registryEntries(store);
    expect(registryBefore.filter((e) => e.direction === 'out')).toHaveLength(1); // seule la pièce en or

    const plan = planCancelPosSale(store, sale);
    expect(plan.registry).toBe(true);
    expect(plan.pieces.map((p) => p.toName)).toEqual(['le lot du salon Marché de Noël', 'le lot du salon Marché de Noël']);

    const at = new Date();
    const cancelled = await cancelPosSale(store, sale.id, { reason: 'erreur de saisie', at });

    // Stock : contre-mouvements, les pièces sont de nouveau dans le lot du salon et revendables ; rien n'est effacé.
    const all = journal(store);
    expect(pieceLocation(all, gold.id)).toBe(fair().locationId);
    expect(pieceLocation(all, fantasy.id)).toBe(fair().locationId);
    expect(fairPieceIds(store, fair()).sort()).toEqual([gold.id, fantasy.id].sort());
    expect(canSell(store, store.get('pieces', gold.id)!, fair().locationId)).toBeNull();
    const reversals = all.filter((m) => m.reverses && sale.movementIds.includes(m.reverses));
    expect(reversals).toHaveLength(2);
    expect(sale.movementIds.every((id) => store.get('movements', id) && !store.get('movements', id)!.deletedAt)).toBe(true);

    // Livre de police : contre-écriture de la sortie, chaîne intacte.
    const entries = registryEntries(store);
    expect(entries).toHaveLength(registryBefore.length + 1);
    const counter = entries.at(-1)!;
    expect(counter.reverses).toBe(registryBefore.find((e) => e.direction === 'out')!.id);
    expect(counter.direction).toBe('in');
    expect(verifyChain(entries)).toEqual({ ok: true });

    // Ticket : conservé, marqué annulé.
    expect(cancelled).toMatchObject({ id: sale.id, number: sale.number, cancelReason: 'erreur de saisie' });
    expect(cancelled.cancelledAt).toBe(at.toISOString());
    expect(cancelled.cancelMovementIds).toHaveLength(2);
    expect(cancelBlocker(store, store.get('posSales', sale.id)!)).toMatch(/déjà annulé/);
    await expect(cancelPosSale(store, sale.id)).rejects.toThrow(/déjà annulé/);

    // Totaux du salon : le ticket annulé ne compte plus.
    expect(fairReport(store, fair())).toMatchObject({ revenueCents: 5_000, count: 1 });
    const day = daySummary(store.all('posSales'), localDay(sale.at), fairId);
    expect(day).toMatchObject({ tickets: 1, pieces: 1, totalCents: 5_000, cancelled: 1 });
    expect(day.sales).toHaveLength(2);

    // Recettes : encaissement d'origine + ligne négative à la date d'annulation, solde nul pour ce ticket.
    const book = recettes(store, Number(sale.at.slice(0, 4)), { vatRegime: 'franchise' });
    const rows = book.rows.filter((r) => r.ref.startsWith(sale.number));
    expect(rows.map((r) => r.amountCents).sort((a, b) => a - b)).toEqual([-15_000, 15_000]);
    expect(rows.find((r) => r.amountCents < 0)).toMatchObject({ ref: `${sale.number} (annulation)`, method: 'card', date: at.toISOString().slice(0, 10) });
    expect(book.totalCents).toBe(5_000);
  });

  it('ticket d’un jour précédent annulé : déduit de la clôture du jour d’annulation', async () => {
    const { fairId, sale } = await fairWithSale();
    const later = new Date(Date.parse(sale.at) + 2 * 86_400_000);
    await cancelPosSale(store, sale.id, { at: later });
    const saleDay = daySummary(store.all('posSales'), localDay(sale.at), fairId);
    expect(saleDay).toMatchObject({ tickets: 1, totalCents: 15_000, cancelled: 0 });
    const cancelDay = daySummary(store.all('posSales'), localDay(later.toISOString()), fairId);
    expect(cancelDay).toMatchObject({ tickets: 0, totalCents: -15_000 });
    expect(cancelDay.refunds.map((r) => r.id)).toEqual([sale.id]);
  });

  it('salon déjà clos : la pièce revient à l’atelier', async () => {
    const { gold, fairId, sale } = await fairWithSale();
    await validateFairReturn(store, fairId, { returned: [], missing: [] });
    expect(planCancelPosSale(store, sale).pieces[0]!.toName).toBe('l’atelier');
    await cancelPosSale(store, sale.id);
    const all = journal(store);
    expect(pieceLocation(all, gold.id)).toBe(WORKSHOP);
    expect(store.get('posSales', sale.id)!.cancelMovementIds).toHaveLength(4);
    expect(fairReport(store, store.get('fairs', fairId)!)).toMatchObject({ revenueCents: 0, count: 0 });
  });

  it('refusé si une pièce a bougé depuis la vente', async () => {
    const { gold, sale } = await fairWithSale();
    await store.batch((b) => { writeMovements(b, [{ nature: 'return', pieceId: gold.id, qty: 1, fromLocationId: OUTSIDE, toLocationId: WORKSHOP }]); });
    expect(cancelBlocker(store, sale)).toMatch(/changé de place/);
    await expect(cancelPosSale(store, sale.id)).rejects.toThrow(/changé de place/);
  });
});

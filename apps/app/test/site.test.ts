import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { OUTSIDE, WORKSHOP } from '@orfesync/stock';
import { sanitizeCatalog, type SiteOrder } from '@orfesync/site-kit';
import { useData } from '@/lib/data';
import { ensureBaseLocations, writeMovements } from '@/lib/domain/journal';
import { saveWorkshop } from '@/lib/domain/workshop';
import { buildSiteCatalog } from '@/lib/domain/site-catalog';
import { needsReturn, planSiteOrder, siteBuyer, siteOrderRef, syncSiteOrders } from '@/lib/domain/site-orders';
import { recordPosSale } from '@/lib/domain/pos';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-site-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' } as never);
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', preciousMetals: true });
});

async function model(name: string, extra: Record<string, unknown> = {}) {
  return store.insert('models', { name, category: 'bague', photoBlobIds: [], published: false, bom: [], laborMinutes: 0, online: true, ...extra } as never);
}
async function variant(modelId: string, label: string, extra: Record<string, unknown> = {}) {
  return store.insert('variants', { modelId, label, pricePublicCents: 12_000, priceProCents: 6_000, priceMode: 'manual', metal: 'ag', fineness: 925, refWeightMg: 3_500, ...extra } as never);
}
async function piece(modelId: string, variantId: string, ref: string, extra: Record<string, unknown> = {}) {
  const p = await store.insert('pieces', { ref, modelId, variantId, label: ref, pricePublicCents: 12_000, priceProCents: 6_000, costCents: 2_500, hallmarked: true, photoBlobIds: [], ...extra } as never);
  const qty = (extra.seriesQty as number | undefined) ?? 1;
  await store.batch((b) => {
    ensureBaseLocations(b, store);
    writeMovements(b, [{ nature: 'production', pieceId: p.id, qty, fromLocationId: OUTSIDE, toLocationId: WORKSHOP, at: '2026-12-01T10:00:00Z' }]);
  });
  return p;
}

const order = (o: Partial<SiteOrder> & Pick<SiteOrder, 'lines'>): SiteOrder => ({
  id: `o${o.number ?? 1001}`, number: 1001, status: 'paid', subtotalCents: 0, shippingCents: 400, totalCents: 0,
  shipping: { methodId: 'lettre-suivie', label: 'Lettre suivie' }, customer: { name: 'Jeanne Martin', email: 'jeanne@example.fr', phone: '0600000000' },
  address: { name: 'Jeanne Martin', line1: '1 rue des Lices', postalCode: '13001', city: 'Marseille', country: 'FR' },
  createdAt: '2026-12-15T09:00:00Z', paidAt: '2026-12-15T09:05:00Z', ...o,
});

describe('catalogue du site', () => {
  it('publie les modèles en ligne, prix public et quantité disponible, sans prix pro ni coût', async () => {
    const lune = await model('Bague Lune', { collection: 'Marée', description: 'Argent recyclé.' });
    const v52 = await variant(lune.id, 'T52', { size: '52', eshop: { platform: 'squarespace', handle: 'bague-lune-argent' } });
    const v54 = await variant(lune.id, 'T54', { size: '54' });
    await piece(lune.id, v52.id, 'LUN-1');
    await piece(lune.id, v52.id, 'LUN-2', { reservedAt: '2026-12-02T10:00:00Z' }); // réservée : pas en ligne
    await piece(lune.id, v54.id, 'LUN-3');
    const off = await model('Collier hors ligne', { online: false });
    await variant(off.id, 'Unique');
    const arch = await model('Archivé', { archived: true });
    await variant(arch.id, 'Unique');
    const fantaisie = await model('Puces laiton', { category: 'boucles' });
    const vf = await variant(fantaisie.id, 'Unique', { metal: 'brass', fineness: undefined, pricePublicCents: 3_000 });
    await piece(fantaisie.id, vf.id, 'PUC-S', { seriesQty: 5 });
    const gratuit = await model('Sans prix');
    await variant(gratuit.id, 'Unique', { pricePublicCents: 0 });

    const cat = buildSiteCatalog(store, new Map([[lune.id, ['https://app.orfesync.fr/api/p/abc.jpg']]]), new Date('2026-12-18T10:00:00Z'));
    expect(cat.source).toBe('app');
    expect(cat.products.map((p) => p.name).sort()).toEqual(['Bague Lune', 'Puces laiton']);
    const p = cat.products.find((x) => x.id === lune.id)!;
    expect(p).toMatchObject({ slug: 'bague-lune-argent', category: 'bagues', collection: 'maree', material: 'Argent 925', weightMg: 3_500, images: [{ url: 'https://app.orfesync.fr/api/p/abc.jpg', alt: 'Bague Lune' }] });
    expect(p.variants).toEqual([
      { id: v52.id, label: 'T52', size: '52', priceCents: 12_000, available: 1 },
      { id: v54.id, label: 'T54', size: '54', priceCents: 12_000, available: 1 },
    ]);
    expect(p.edition).toBeUndefined();
    const f = cat.products.find((x) => x.id === fantaisie.id)!;
    expect(f).toMatchObject({ slug: 'puces-laiton', category: 'boucles-doreilles', material: 'Laiton', edition: 'series', editionSize: 5 });
    expect(f.variants[0]!.available).toBe(5);
    expect(cat.categories).toEqual([{ slug: 'bagues', label: 'Bagues' }, { slug: 'boucles-doreilles', label: 'Boucles d’oreilles' }]);
    expect(cat.collections).toEqual([{ slug: 'maree', name: 'Marée' }]);
    const json = JSON.stringify(cat);
    expect(json).not.toMatch(/priceProCents|costCents|6000|2500|LUN-1/);
    // Accepté tel quel par le contrôle du serveur
    expect(sanitizeCatalog(cat).products).toHaveLength(2);
  });

  it('pièce unique et adresses sans doublon', async () => {
    const a = await model('Jonc');
    const va = await variant(a.id, 'Unique');
    await piece(a.id, va.id, 'JON-1');
    const b = await model('Jonc');
    await variant(b.id, 'Unique');
    const cat = buildSiteCatalog(store, new Map());
    expect(cat.products.map((p) => p.slug).sort()).toEqual(['jonc', 'jonc-2']);
    expect(cat.products.find((p) => p.id === a.id)!.edition).toBe('unique');
  });
});

describe('commandes du site', () => {
  it('intègre une commande payée comme vente, crée la cliente, consomme, puis republie', async () => {
    const m = await model('Bague Lune');
    const v = await variant(m.id, 'T52');
    const p1 = await piece(m.id, v.id, 'LUN-1');
    const o = order({ lines: [{ productId: m.id, variantId: v.id, name: 'Bague Lune', variantLabel: 'T52', qty: 1, unitCents: 11_000 }], subtotalCents: 11_000, totalCents: 11_400 });
    const consume = vi.fn(async () => ({ ok: true }));
    const after = vi.fn(async () => {});
    const r = await syncSiteOrders(store, { fetchPending: async () => [o], consume, after });
    expect(r).toEqual({ integrated: 1, conflicts: [] });
    expect(consume).toHaveBeenCalledWith([o.id]);
    expect(after).toHaveBeenCalledOnce();
    const sale = store.all('posSales').find((s) => s.externalRef === siteOrderRef(o))!;
    expect(sale).toMatchObject({ channel: 'eshop', method: 'card', totalCents: 11_000, buyerName: 'Jeanne Martin', lines: [{ pieceId: p1.id, priceCents: 11_000 }] });
    const client = store.get('clients', sale.clientId!)!;
    expect(client).toMatchObject({ firstName: 'Jeanne', name: 'Martin', email: 'jeanne@example.fr', address: { city: 'Marseille' } });

    // Rejouée (consommation perdue) : jamais deux ventes
    consume.mockClear();
    const again = await syncSiteOrders(store, { fetchPending: async () => [o], consume, after });
    expect(again.integrated).toBe(0);
    expect(consume).toHaveBeenCalledWith([o.id]);
    expect(store.all('posSales').filter((s) => s.externalRef === siteOrderRef(o))).toHaveLength(1);
  });

  it('conflit : pièce vendue entre-temps → ni vente ni consommation', async () => {
    const m = await model('Bague Lune');
    const v = await variant(m.id, 'T52');
    const p1 = await piece(m.id, v.id, 'LUN-1');
    await recordPosSale(store, { lines: [{ pieceId: p1.id, priceCents: 12_000 }], discountCents: 0, method: 'cash' });
    const o = order({ number: 1002, lines: [{ productId: m.id, variantId: v.id, name: 'Bague Lune', qty: 1, unitCents: 12_000 }] });
    const plan = planSiteOrder(store, o);
    expect(plan.ok).toBe(false);
    const consume = vi.fn(async () => ({ ok: true }));
    const r = await syncSiteOrders(store, { fetchPending: async () => [o], consume });
    expect(r.integrated).toBe(0);
    expect(r.conflicts.map((x) => x.number)).toEqual([1002]);
    expect(consume).not.toHaveBeenCalled();
    expect(store.all('posSales').some((s) => s.externalRef === 'SITE-1002')).toBe(false);
  });

  it('série : plusieurs exemplaires de la même pièce ; remboursée après coup → retour à enregistrer', async () => {
    const m = await model('Puces', { category: 'boucles' });
    const v = await variant(m.id, 'Unique', { pricePublicCents: 3_000 });
    const s = await piece(m.id, v.id, 'PUC-S', { seriesQty: 3 });
    const o = order({ number: 1003, lines: [{ productId: m.id, variantId: v.id, name: 'Puces', qty: 2, unitCents: 3_000 }] });
    const plan = planSiteOrder(store, o);
    expect(plan).toEqual({ ok: true, lines: [{ pieceId: s.id, priceCents: 3_000 }, { pieceId: s.id, priceCents: 3_000 }] });
    expect(planSiteOrder(store, { ...o, lines: [{ ...o.lines[0]!, qty: 4 }] }).ok).toBe(false);
    await syncSiteOrders(store, { fetchPending: async () => [o], consume: async () => ({}) });
    expect(store.all('posSales').find((x) => x.externalRef === 'SITE-1003')!.lines).toHaveLength(2);
    expect(needsReturn(store, o)).toBeUndefined();
    expect(needsReturn(store, { ...o, status: 'refunded' })?.externalRef).toBe('SITE-1003');
  });

  it('acheteuse : prénom et nom séparés, adresse sans pays', () => {
    expect(siteBuyer(order({ lines: [] }))).toEqual({ firstName: 'Jeanne', name: 'Martin', email: 'jeanne@example.fr', phone: '0600000000', address: { line1: '1 rue des Lices', postalCode: '13001', city: 'Marseille' } });
    expect(siteBuyer(order({ lines: [], customer: {}, address: undefined }))).toBeUndefined();
  });
});

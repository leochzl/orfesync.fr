import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { WORKSHOP, materialStock, pieceStatus } from '@orfesync/stock';
import { verifyChain } from '@orfesync/registry';
import { useData } from '@/lib/data';
import { journal } from '@/lib/domain/journal';
import { registryEntries } from '@/lib/domain/registry';
import { seedDemo } from '@/lib/demo/seed';
import { DEMO_VERSION } from '@/lib/demo/mode';

const NOW = new Date('2026-12-09T09:00:00Z');
let store: LocalStore;

beforeAll(async () => {
  store = await LocalStore.open('test-demo', 'demo-dev');
  useData.setState({ store, deviceId: 'demo-dev', accountId: 'demo', status: 'open' });
  await seedDemo(store, { now: NOW });
});

describe('atelier d’exemple', () => {
  it('atelier fictif, accueil terminé, horloge rétablie', () => {
    const w = store.get('workshop', 'workshop')!;
    expect(w.nomCommercial).toBe('Atelier des Lices');
    expect(w.onboardedAt).toBeTruthy();
    expect(w.demoVersion).toBe(DEMO_VERSION);
    expect(w.preciousMetals).toBe(true);
    expect(Math.abs(Date.now() - new Date().getTime())).toBeLessThan(1000);
    expect(Date.now()).toBeGreaterThan(Date.parse('2026-01-01'));
  });

  it('livre de police chaîné et vérifiable', () => {
    const entries = registryEntries(store);
    expect(entries.length).toBeGreaterThan(5);
    expect(verifyChain(entries)).toEqual({ ok: true });
  });

  it('aucun stock négatif à l’atelier', () => {
    const movs = journal(store);
    for (const m of store.all('materials')) {
      const s = materialStock(movs, m.id, { locationId: WORKSHOP });
      expect(s.qty, m.name).toBeGreaterThanOrEqual(0);
    }
  });

  it('dates étalées sur les mois précédents', () => {
    const ats = journal(store).map((m) => Date.parse(m.at));
    expect(Math.min(...ats)).toBeLessThan(NOW.getTime() - 100 * 864e5);
    expect(Math.max(...ats)).toBeLessThan(NOW.getTime());
  });

  it('pièces, dépôt, salons, ventes, factures, commande, dépenses', () => {
    const pieces = store.all('pieces');
    expect(pieces.length).toBeGreaterThanOrEqual(20);
    const movs = journal(store);
    const locs = store.all('locations');
    const statuses = pieces.map((p) => pieceStatus(movs, p.id, locs));
    expect(statuses).toContain('consigned');
    expect(statuses).toContain('fair');
    expect(statuses).toContain('sold');
    expect(statuses).toContain('workshop');

    const [dep] = store.all('consignments');
    expect(dep?.status).toBe('active');
    expect(dep?.pieces).toHaveLength(6);
    expect(dep?.declarations).toHaveLength(4); // 2 au relevé, 2 récentes via le portail

    expect(store.all('fairs').map((f) => f.status).sort()).toEqual(['closed', 'packed']);
    expect(store.all('posSales').length).toBeGreaterThanOrEqual(3);

    const inv = store.all('invoices');
    expect(inv.filter((i) => i.kind === 'quote' && i.status === 'issued')).toHaveLength(1);
    const issued = inv.filter((i) => i.kind !== 'quote' && i.status !== 'draft');
    expect(issued.length).toBeGreaterThanOrEqual(3);
    expect(issued.some((i) => i.status === 'paid')).toBe(true);
    expect(issued.some((i) => i.status === 'issued' && i.dueAt! < '2026-12-09')).toBe(true);

    const [order] = store.all('orders');
    expect(order?.type).toBe('custom');
    expect(order?.steps.filter((s) => s.done).length).toBe(4);
    expect(store.all('expenses').length).toBeGreaterThanOrEqual(3);
    expect(store.all('purchases').map((p) => p.kind).sort()).toEqual(['individual', 'supplier']);
    expect(store.all('meltBatches')[0]?.status).toBe('done');
  });

  it('rien en file d’envoi, aucun nom réel', () => {
    expect(store.all('outbox')).toHaveLength(0);
    expect(JSON.stringify(store.exportSnapshot()).toLowerCase()).not.toContain('capobianco');
  });

  it('ne refait rien sur une base déjà remplie', async () => {
    const n = store.all('pieces').length;
    await seedDemo(store, { now: NOW });
    expect(store.all('pieces')).toHaveLength(n);
  });
});

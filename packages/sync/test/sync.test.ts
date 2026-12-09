import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import {
  deviceFile, exportBackup, ForeignDataError, FormatError, historyFile, listHistory, memoryBackend, memoryMeta, pack, readBackup, readHeader,
  syncAlert, syncOnce, unpack, WORKSHOP_FILE,
} from '../src';

const material = { kind: 'metal' as const, name: 'Or 750 — vieux bijoux', metal: 'au' as const, fineness: 750, unit: 'mg' as const };

async function device(name: string, dev: string) {
  return { store: await LocalStore.open(name, dev), meta: memoryMeta(), deviceId: dev };
}

describe('format .orfe', () => {
  it('aller-retour avec et sans gzip', async () => {
    const snap = { schemaVersion: 1, tables: { materials: [{ id: 'a', name: 'Argent 925 — fil' }] } };
    for (const gz of [true, false]) {
      const bytes = await pack(snap, { accountId: 'u1', deviceId: 'd1', hlc: 'h', createdAt: '2026-12-09T00:00:00Z' }, gz);
      expect(readHeader(bytes).accountId).toBe('u1');
      expect((await unpack(bytes)).snapshot).toEqual(snap);
    }
  });
  it('refuse un fichier étranger, tronqué, futur ou endommagé', async () => {
    expect(() => readHeader(new Uint8Array([1, 2, 3]))).toThrow(FormatError);
    const ok = await pack({ schemaVersion: 1, tables: {} }, { accountId: 'u', deviceId: 'd', hlc: '', createdAt: '' });
    const future = ok.slice(); future[4] = 9;
    expect(() => readHeader(future)).toThrow(/plus récente/);
    expect(() => readHeader(ok.slice(0, 12))).toThrow(/tronquée/);
    const badHeader = ok.slice(); badHeader[10] = 0x7b + 1;
    expect(() => readHeader(badHeader)).toThrow(/illisible/);
    const broken = ok.slice(0, ok.length - 5);
    await expect(unpack(broken)).rejects.toThrow(/endommagée/);
  });
});

describe('syncOnce', () => {
  it('deux appareils convergent via la cible, sans réécrire inutilement', async () => {
    let t = 1000;
    const backend = memoryBackend(() => ++t);
    const a = await device('sync-a', 'devA');
    const b = await device('sync-b', 'devB');
    const ctx = (d: typeof a) => ({ ...d, backend, backendKey: 'mem', accountId: 'u1' });

    await a.store.insert('materials', material);
    const r1 = await syncOnce(ctx(a));
    expect(r1.pushed).toBe(true);
    expect(backend.files.has(WORKSHOP_FILE)).toBe(true);
    expect(backend.files.has(deviceFile('devA'))).toBe(true);

    const r2 = await syncOnce(ctx(b));
    expect(r2.pulled).toEqual([deviceFile('devA')]);
    expect(b.store.all('materials')).toHaveLength(1);

    await b.store.insert('movements', { at: '2026-12-09T10:00:00Z', nature: 'purchase_individual', materialId: 'x', qty: 12000, weightMg: 12000, metal: 'au', fineness: 750, fromLocationId: 'outside', toLocationId: 'workshop', counterpartyId: 'c' });
    await syncOnce(ctx(b));
    const r3 = await syncOnce(ctx(a));
    expect(a.store.all('movements')).toHaveLength(1);
    expect(r3.pulled).toEqual([deviceFile('devB')]);

    const idle = await syncOnce(ctx(a));
    expect(idle).toMatchObject({ pulled: [], pushed: false, changed: 0 });
  });

  it('refuse un emplacement d’un autre compte', async () => {
    const backend = memoryBackend();
    const a = await device('foreign-a', 'devA');
    await a.store.insert('materials', material);
    await syncOnce({ ...a, backend, backendKey: 'm', accountId: 'u1' });
    const b = await device('foreign-b', 'devB');
    await expect(syncOnce({ ...b, backend, backendKey: 'm', accountId: 'u2' })).rejects.toBeInstanceOf(ForeignDataError);
  });

  it('ignore et signale un fichier illisible', async () => {
    const backend = memoryBackend();
    await backend.write('appareil-zz.orfe', new Uint8Array([9, 9, 9]), 'x');
    const a = await device('bad-a', 'devA');
    const r = await syncOnce({ ...a, backend, backendKey: 'm', accountId: 'u1' });
    expect(r.unreadable).toEqual(['appareil-zz.orfe']);
  });

  it('relit son propre fichier après une base effacée', async () => {
    const backend = memoryBackend();
    const a = await device('wipe-a', 'devA');
    await a.store.insert('materials', material);
    await syncOnce({ ...a, backend, backendKey: 'm', accountId: 'u1' });
    const fresh = await device('wipe-a2', 'devA');
    await syncOnce({ ...fresh, backend, backendKey: 'm', accountId: 'u1' });
    expect(fresh.store.all('materials')).toHaveLength(1);
  });

  it('garde une copie par jour et purge au-delà de 30 jours', async () => {
    const backend = memoryBackend();
    await backend.write(historyFile('2026-10-01', 'old'), new Uint8Array([1]), 'x');
    const a = await device('hist-a', 'devA');
    await a.store.insert('materials', material);
    await syncOnce({ ...a, backend, backendKey: 'm', accountId: 'u1', now: new Date('2026-12-09T12:00:00Z') });
    const h = await listHistory(backend);
    expect(h.map((x) => x.day)).toEqual(['2026-12-09']);
    const { snapshot } = await readBackup(await backend.read(h[0]!.name), 'u1');
    expect(snapshot.tables.materials).toHaveLength(1);
    await expect(readBackup(await backend.read(h[0]!.name), 'autre')).rejects.toThrow(/autre compte/);
  });

  it('export manuel lisible', async () => {
    const a = await device('exp-a', 'devA');
    await a.store.insert('materials', material);
    const bytes = await exportBackup(a.store, 'u1', 'devA');
    expect(readHeader(bytes).deviceId).toBe('devA');
    await memoryBackend().remove('rien');
    await expect(memoryBackend().read('absent')).rejects.toThrow();
  });
});

describe('alerte de synchro', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  it('silencieuse hors ligne, sans date ou récente', () => {
    expect(syncAlert('2026-12-01T00:00:00Z', now, false)).toBeNull();
    expect(syncAlert(null, now, true)).toBeNull();
    expect(syncAlert('2026-12-09T00:00:00Z', now, true)).toBeNull();
  });
  it('en heures puis en jours', () => {
    expect(syncAlert('2026-12-08T00:00:00Z', now, true)).toMatch(/36 heures/);
    expect(syncAlert('2026-12-01T00:00:00Z', now, true, 'Google Drive')).toMatch(/8 jours.*Google Drive/);
  });
});

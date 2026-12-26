import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import {
  deviceFile, exportBackup, ForeignDataError, FormatError, historyFile, listHistory, memoryBackend, memoryMeta, pack, readBackup, readHeader,
  photoFile, syncAlert, unusedPhotos, syncOnce, unpack, WORKSHOP_FILE,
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

describe('photos synchronisées à part', () => {
  it('un fichier par photo, fichier d’appareil léger, photos reprises sur l’autre appareil', async () => {
    let t = 5000;
    const backend = memoryBackend(() => ++t);
    const a = await device('ph-a', 'phA');
    const b = await device('ph-b', 'phB');
    const ctx = (d: typeof a) => ({ ...d, backend, backendKey: 'mem', accountId: 'u1' });
    const big = 'data:image/webp;base64,' + 'A'.repeat(400_000);
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push((await a.store.insert('blobs', { mime: 'image/webp', size: 300_000, data: big + i, thumb: 'data:image/webp;base64,th' + i })).id);
    await syncOnce(ctx(a));
    for (const id of ids) expect(backend.files.has(photoFile(id))).toBe(true);
    // 5 photos de 400 ko : le fichier de l'appareil n'en contient aucune
    expect(backend.files.get(deviceFile('phA'))!.data.length).toBeLessThan(20_000);
    const { snapshot } = await unpack(backend.files.get(deviceFile('phA'))!.data);
    expect((snapshot.tables as { blobs: { data: string }[] }).blobs.every((r) => r.data === '')).toBe(true);
    // la base de A garde ses photos
    expect(a.store.get('blobs', ids[0])!.data).toBe(big + 0);

    await syncOnce(ctx(b));
    expect(b.store.get('blobs', ids[3])!.data).toBe(big + 3);
    expect(b.store.get('blobs', ids[3])!.thumb).toBe('data:image/webp;base64,th3');
    expect((b.store.get('blobs', ids[3]) as unknown as { _file?: boolean })._file).toBeUndefined();

    // une nouvelle photo ne renvoie que son propre fichier
    const writes: string[] = [];
    const spy = { ...backend, write: async (n: string, d: Uint8Array, m: string) => { writes.push(n); await backend.write(n, d, m); } };
    const id6 = (await a.store.insert('blobs', { mime: 'image/webp', size: 10, data: 'data:image/webp;base64,neuve' })).id;
    await syncOnce({ ...a, backend: spy, backendKey: 'mem', accountId: 'u1' });
    expect(writes.filter((n) => n.startsWith('photo-'))).toEqual([photoFile(id6)]);
  });

  it('photo absente au moment de la fusion : rattrapée à la synchro suivante', async () => {
    let t = 9000;
    const backend = memoryBackend(() => ++t);
    const a = await device('hole-a', 'hA');
    const b = await device('hole-b', 'hB');
    const ctx = (d: typeof a) => ({ ...d, backend, backendKey: 'mem', accountId: 'u1' });
    const id = (await a.store.insert('blobs', { mime: 'image/webp', size: 10, data: 'data:image/webp;base64,xyz' })).id;
    await syncOnce(ctx(a));
    const saved = backend.files.get(photoFile(id))!;
    backend.files.delete(photoFile(id));
    await syncOnce(ctx(b));
    expect(b.store.get('blobs', id)!.data).toBe('');
    backend.files.set(photoFile(id), saved);
    await syncOnce(ctx(b));
    expect(b.store.get('blobs', id)!.data).toBe('data:image/webp;base64,xyz');
  });

  it('ancien format (photos dans le fichier de l’appareil) toujours lu', async () => {
    const backend = memoryBackend();
    const b = await device('old-b', 'oB');
    const snap = { schemaVersion: 1, tables: { blobs: [{ id: 'p1', hlc: '0000000000001-0000-zz', mime: 'image/jpeg', size: 3, data: 'data:image/jpeg;base64,old', createdAt: '', updatedAt: '', deviceId: 'zz' }] } };
    await backend.write(WORKSHOP_FILE, new TextEncoder().encode(JSON.stringify({ format: 'orfesync', version: 1, accountId: 'u1', createdAt: '' })), 'application/json');
    await backend.write(deviceFile('zz'), await pack(snap, { accountId: 'u1', deviceId: 'zz', hlc: 'h', createdAt: '' }), 'application/octet-stream');
    await syncOnce({ ...b, backend, backendKey: 'mem', accountId: 'u1' });
    expect(b.store.get('blobs', 'p1')!.data).toBe('data:image/jpeg;base64,old');
  });
});

describe('ménage des photos', () => {
  const day = 864e5;
  // Heure réelle : les suppressions sont datées par la base locale, une date figée finit par échouer.
  const now = Date.now();
  const old = new Date(now - 3 * day).toISOString();
  it('repère les photos que plus rien n’utilise', () => {
    const tables = {
      blobs: [
        { id: 'p-model', createdAt: old }, { id: 'p-logo', createdAt: old }, { id: 'p-orphan', createdAt: old },
        { id: 'p-fresh', createdAt: new Date(now - 3600_000).toISOString() }, { id: 'p-gone', createdAt: old, deletedAt: old },
        { id: 'p-undo', createdAt: old }, { id: 'p-deadref', createdAt: old },
      ],
      models: [
        { id: 'm1', photoBlobIds: ['p-model'] },
        { id: 'm2', photoBlobIds: ['p-undo'], deletedAt: new Date(now - 60_000).toISOString() },
        { id: 'm3', photoBlobIds: ['p-deadref'], deletedAt: old },
      ],
      workshop: [{ id: 'w', branding: { logoBlobId: 'p-logo' } }],
    };
    expect(unusedPhotos(tables, now).sort()).toEqual(['p-deadref', 'p-orphan']);
  });

  it('retire de la cible les fichiers photo sans photo, jamais un envoi en cours', async () => {
    let t = 0;
    const backend = memoryBackend(() => t);
    const a = await device('gc-a', 'gA');
    const keep = (await a.store.insert('blobs', { mime: 'image/webp', size: 1, data: 'data:x' })).id;
    const gone = (await a.store.insert('blobs', { mime: 'image/webp', size: 1, data: 'data:y' })).id;
    t = now - 40 * day;
    await syncOnce({ ...a, backend, backendKey: 'mem', accountId: 'u1', now: new Date(t) });
    await backend.write(photoFile('inconnue-vieille'), new Uint8Array([1]), '');
    t = now - 60_000;
    await backend.write(photoFile('inconnue-recente'), new Uint8Array([1]), '');
    await a.store.remove('blobs', gone);
    t = now;
    // supprimée à l'instant : son fichier reste 30 jours (copies quotidiennes)
    const r1 = await syncOnce({ ...a, backend, backendKey: 'mem', accountId: 'u1', now: new Date(now) });
    expect(r1.removedPhotos).toBe(1);
    expect(backend.files.has(photoFile('inconnue-vieille'))).toBe(false);
    expect(backend.files.has(photoFile('inconnue-recente'))).toBe(true);
    expect(backend.files.has(photoFile(gone))).toBe(true);
    expect(backend.files.has(photoFile(keep))).toBe(true);
    const r2 = await syncOnce({ ...a, backend, backendKey: 'mem', accountId: 'u1', now: new Date(now + 31 * day) });
    expect(backend.files.has(photoFile(gone))).toBe(false);
    expect(backend.files.has(photoFile(keep))).toBe(true);
    expect(backend.files.has(photoFile('inconnue-recente'))).toBe(false);
    expect(r2.removedPhotos).toBe(2);
  });
});

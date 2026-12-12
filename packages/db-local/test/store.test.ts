import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { HlcClock, ImmutableError, LocalStore, ReadOnlyError, uuidv7, WORKSHOP_ID } from '../src';

const material = { kind: 'metal' as const, name: 'Argent 925 — fil 1 mm', metal: 'ag' as const, fineness: 925, unit: 'mg' as const };
const move = (extra: Record<string, unknown> = {}) => ({
  at: '2026-12-09T10:00:00Z',
  nature: 'purchase' as const,
  materialId: 'm1',
  qty: 12_000,
  weightMg: 12_000,
  metal: 'ag' as const,
  fineness: 925,
  fromLocationId: 'outside',
  toLocationId: 'workshop',
  ...extra,
});

describe('LocalStore', () => {
  it('insère, relit après réouverture, met à jour', async () => {
    const s = await LocalStore.open('t-basic', 'devA');
    const m = await s.insert('materials', material);
    expect(s.get('materials', m.id)?.name).toBe(material.name);
    await s.update('materials', m.id, { alertThreshold: 5000 });
    const s2 = await LocalStore.open('t-basic', 'devA');
    expect(s2.get('materials', m.id)?.alertThreshold).toBe(5000);
    expect(s2.all('materials')).toHaveLength(1);
  });

  it('refuse de modifier ou supprimer le journal', async () => {
    const s = await LocalStore.open('t-immu', 'devA');
    const mv = await s.insert('movements', move());
    await expect(s.update('movements', mv.id, { qty: 1 })).rejects.toBeInstanceOf(ImmutableError);
    await expect(s.remove('movements', mv.id)).rejects.toBeInstanceOf(ImmutableError);
    await expect(s.insert('movements', { ...move(), id: mv.id })).rejects.toBeInstanceOf(ImmutableError);
  });

  it('fusion LWW entre deux appareils + tombstone', async () => {
    const a = await LocalStore.open('ta', 'devA');
    const b = await LocalStore.open('tb', 'devB');
    const m = await a.insert('materials', material);
    await b.mergeSnapshot(a.exportSnapshot());
    await b.update('materials', m.id, { name: 'Argent 925 — fil 0,8 mm' });
    await a.mergeSnapshot(b.exportSnapshot());
    expect(a.get('materials', m.id)?.name).toBe('Argent 925 — fil 0,8 mm');
    // La suppression doit être postérieure à la modification (sinon égalité d'horodatage départagée par l'appareil).
    await new Promise((r) => setTimeout(r, 5));
    await a.remove('materials', m.id);
    await b.mergeSnapshot(a.exportSnapshot());
    expect(b.get('materials', m.id)).toBeUndefined();
    expect(b.isDeleted('materials', m.id)).toBe(true);
    expect(b.isDeleted('materials', 'inconnu')).toBe(false);
    expect(b.isDeleted('materials', undefined)).toBe(false);
  });

  it('le journal fusionne par union, sans conflit', async () => {
    const a = await LocalStore.open('ja', 'devA');
    const b = await LocalStore.open('jb', 'devB');
    await a.insert('movements', move());
    await b.insert('movements', move({ qty: 3000, weightMg: 3000 }));
    await a.mergeSnapshot(b.exportSnapshot());
    await b.mergeSnapshot(a.exportSnapshot());
    expect(a.all('movements')).toHaveLength(2);
    expect(b.all('movements')).toHaveLength(2);
    const again = await a.mergeSnapshot(b.exportSnapshot());
    expect(again.changed).toBe(0);
  });

  it('une facture émise n’est jamais écrasée par un brouillon', async () => {
    const a = await LocalStore.open('fa', 'devA');
    const b = await LocalStore.open('fb', 'devB');
    const inv = await a.insert('invoices', { kind: 'invoice', series: 'A', lines: [], payments: [], status: 'draft' });
    await b.mergeSnapshot(a.exportSnapshot());
    await a.update('invoices', inv.id, { status: 'issued', number: 'F-A-2026-0001' });
    await new Promise((r) => setTimeout(r, 2));
    await b.update('invoices', inv.id, { note: 'brouillon modifié' });
    await a.mergeSnapshot(b.exportSnapshot());
    expect(a.get('invoices', inv.id)?.status).toBe('issued');
  });

  it('deux versions émises différentes : conflit signalé, locale conservée', async () => {
    const a = await LocalStore.open('ca', 'devA');
    const b = await LocalStore.open('cb', 'devB');
    const inv = await a.insert('invoices', { kind: 'invoice', series: 'A', lines: [], payments: [], status: 'draft' });
    await b.mergeSnapshot(a.exportSnapshot());
    await a.update('invoices', inv.id, { status: 'issued', number: 'F-A-2026-0001' });
    await new Promise((r) => setTimeout(r, 2));
    await b.update('invoices', inv.id, { status: 'issued', number: 'F-B-2026-0001' });
    const r = await a.mergeSnapshot(b.exportSnapshot());
    expect(r.conflicts).toHaveLength(1);
    expect(a.get('invoices', inv.id)?.number).toBe('F-A-2026-0001');
  });

  it('écritures groupées atomiques (batch)', async () => {
    const s = await LocalStore.open('batch', 'devA');
    let changes = 0;
    s.onLocalChange(() => changes++);
    await s.batch((w) => {
      const m = w.insert('materials', material);
      w.insert('movements', move({ materialId: m.id }));
      w.update('materials', m.id, { alertThreshold: 1000 });
    });
    expect(s.all('materials')[0]?.alertThreshold).toBe(1000);
    expect(s.all('movements')).toHaveLength(1);
    expect(changes).toBeGreaterThan(0);
    await s.batch(() => {});
  });

  it('lecture seule : aucune écriture', async () => {
    const s = await LocalStore.open('ro', 'devA');
    s.setReadOnly(true);
    expect(s.isReadOnly()).toBe(true);
    await expect(s.insert('materials', material)).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(s.batch(() => {})).rejects.toBeInstanceOf(ReadOnlyError);
  });

  it('supprimer un fichier vide son contenu', async () => {
    const s = await LocalStore.open('blob', 'devA');
    const f = await s.insert('blobs', { mime: 'image/webp', size: 10, data: 'AAAA', name: 'piece.webp' });
    await s.remove('blobs', f.id);
    const row = s.exportSnapshot().tables.blobs![0] as unknown as { data: string; deletedAt: string };
    expect(row.data).toBe('');
    expect(row.deletedAt).toBeTruthy();
  });

  it('l’outbox reste sur l’appareil', async () => {
    const s = await LocalStore.open('outbox', 'devA');
    await s.insert('outbox', { kind: 'email', payload: {}, status: 'pending', attempts: 0 });
    expect(s.exportSnapshot().tables.outbox).toBeUndefined();
    expect(s.maxHlc()).toBe('');
  });

  it('upsert du singleton atelier, séquence atomique, méta, restauration', async () => {
    const s = await LocalStore.open('misc', 'devA');
    await s.upsert('workshop', WORKSHOP_ID, { raisonSociale: 'Atelier des Lices' });
    await s.upsert('workshop', WORKSHOP_ID, { siret: '12345678900011' });
    expect(s.get('workshop', WORKSHOP_ID)?.siret).toBe('12345678900011');
    expect(await s.nextSequence('F')).toBe(1);
    expect(await s.nextSequence('F')).toBe(2);
    await s.setMeta('k', { a: 1 });
    expect(await s.getMeta('k')).toEqual({ a: 1 });
    const snap = s.exportSnapshot();
    await s.insert('materials', material);
    await s.replaceAll(snap);
    expect(s.all('materials')).toHaveLength(0);
    expect(s.get('workshop', WORKSHOP_ID)?.raisonSociale).toBe('Atelier des Lices');
    await expect(s.mergeSnapshot({ schemaVersion: 99, tables: {} })).rejects.toThrow(/plus récente/);
    await s.destroy();
  });
});

describe('HLC et identifiants', () => {
  it('HLC monotone et comparable', () => {
    const c = new HlcClock('d');
    const a = c.now();
    const b = c.now();
    expect(b > a).toBe(true);
    c.receive(HlcClock.format(Date.now() + 60_000, 3, 'x'));
    expect(c.now() > b).toBe(true);
  });
  it('UUIDv7 triables', () => {
    const a = uuidv7();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(a[14]).toBe('7');
  });
});

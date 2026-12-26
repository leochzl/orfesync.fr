import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { createModel } from '@/lib/domain/catalog';

describe('nouveau modèle (téléphone : photos, nom, prix)', () => {
  it('garde les photos et fixe le prix public de la déclinaison « Unique »', async () => {
    const store = await LocalStore.open('model-create-1', 'mc1');
    const id = await createModel(store, { name: ' Lune ', category: 'bracelet', photoBlobIds: ['b1', 'b2'], pricePublicCents: 3900 });
    const m = store.get('models', id)!;
    expect(m).toMatchObject({ name: 'Lune', category: 'bracelet', photoBlobIds: ['b1', 'b2'] });
    const v = store.all('variants').filter((x) => x.modelId === id);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ label: 'Unique', pricePublicCents: 3900, priceProCents: 0, priceMode: 'manual' });
  });

  it('sans prix : prix calculé, comme avant', async () => {
    const store = await LocalStore.open('model-create-2', 'mc2');
    const id = await createModel(store, { name: 'Soleil', category: 'bague' });
    const v = store.all('variants').find((x) => x.modelId === id)!;
    expect(v).toMatchObject({ pricePublicCents: 0, priceMode: 'computed' });
    expect(store.get('models', id)!.photoBlobIds).toEqual([]);
  });
});

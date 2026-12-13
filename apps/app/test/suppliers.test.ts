import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { createParty, partyDeleteBlock, partyName, partyStats, updateParty } from '@/lib/domain/suppliers';

describe('fournisseurs et vendeurs particuliers', () => {
  it('statistiques : achats non annulés, dépenses à son nom (hors dépenses nées d’un achat)', async () => {
    const store = await LocalStore.open('sup-1', 'd1');
    const id = await createParty(store, 'supplier', { name: '  Comptoir des Métaux ', email: ' ' });
    const c = store.get('counterparties', id)!;
    expect(c).toMatchObject({ kind: 'supplier', name: 'Comptoir des Métaux' });
    expect(c.email).toBeUndefined();
    await store.insert('purchases', { kind: 'supplier', number: 'A-1', at: '2026-11-02T10:00:00Z', counterpartyId: id, lines: [], totalCents: 12000, movementIds: [] });
    await store.insert('purchases', { kind: 'supplier', number: 'A-2', at: '2026-12-01T10:00:00Z', counterpartyId: id, lines: [], totalCents: 5000, movementIds: [], cancelledAt: '2026-12-02T10:00:00Z' });
    await store.insert('expenses', { date: '2026-12-05', supplier: 'comptoir des metaux', label: 'Scie', category: 'outillage', amountCents: 3000, method: 'card' });
    await store.insert('expenses', { date: '2026-12-06', supplier: 'Comptoir des métaux', label: 'Achat A-1', category: 'matiere', amountCents: 12000, method: 'card', purchaseId: 'x' });
    const s = partyStats(store.all('counterparties'), store.all('purchases'), store.all('expenses')).get(id)!;
    expect(s).toEqual({ purchases: 2, totalCents: 12000, lastAt: '2026-12-05', expenses: 1, expenseCents: 3000 });
    expect(partyDeleteBlock(store, id)).toMatch(/2 achats/);
  });

  it('fiche sans achat : supprimable ; modification ; nom complet', async () => {
    const store = await LocalStore.open('sup-2', 'd1');
    const id = await createParty(store, 'individual', { name: 'Durand', firstName: 'Camille', idDocument: { type: 'cni', number: 'X1' } });
    expect(partyDeleteBlock(store, id)).toBeUndefined();
    await updateParty(store, id, { name: 'Durand-Martin', firstName: 'Camille' });
    expect(partyName(store.get('counterparties', id)!)).toBe('Camille Durand-Martin');
    await expect(createParty(store, 'supplier', { name: ' ' })).rejects.toThrow(/nom/);
  });
});

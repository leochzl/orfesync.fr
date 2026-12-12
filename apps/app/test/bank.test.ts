import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { parseBankStatement } from '@orfesync/finance';
import { useData } from '@/lib/data';
import { saveWorkshop } from '@/lib/domain/workshop';
import { saveClient } from '@/lib/domain/clients';
import { issueDocument, saveDraft } from '@/lib/domain/invoices';
import { recettes } from '@/lib/domain/accounting';
import { applyProposal, ignoreLine, importStatement, linkExpense, liveBankLines, pendingCount, proposals, undoLine } from '@/lib/domain/bank';

let store: LocalStore;
let n = 0;

beforeEach(async () => {
  store = await LocalStore.open(`test-bank-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' });
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', siret: '12345678900012', address: { line1: '3 rue des Orfèvres', postalCode: '13001', city: 'Marseille' } });
});

const CSV = `Date;Libellé;Débit;Crédit
15/12/2026;VIR SEPA RECU DE MME CAMILLE DURAND;;35,00
16/12/2026;CB LA POSTE 15/12;-8,90;
17/12/2026;VIR ETSY PAYOUT;;120,00
18/12/2026;PRLV URSSAF;-150,00;
`;

describe('relevé bancaire', () => {
  it('importe sans doublon, rapproche une facture, crée et lie une dépense, défait', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Durand', firstName: 'Camille' });
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: [{ label: 'Mise à taille', nature: 'service', qty: 1, unitPriceCents: 3500 }] });
    await issueDocument(store, d.id, {}, new Date('2026-12-10T10:00:00Z'));

    const first = await importStatement(store, parseBankStatement(CSV));
    expect(first).toMatchObject({ added: 4, skipped: 0, lastDate: '2026-12-18' });
    expect((await importStatement(store, parseBankStatement(CSV))).added).toBe(0);

    const lines = store.all('bankLines');
    const p = proposals(store, lines);
    const byLabel = (s: string) => lines.find((l) => l.label.includes(s))!;
    const vir = byLabel('DURAND');
    expect(p.get(vir.id)).toEqual({ kind: 'invoice', invoiceId: d.id, sure: true });
    expect(p.get(byLabel('ETSY').id)).toMatchObject({ kind: 'payout', source: 'eshop' });
    expect(p.get(byLabel('URSSAF').id)).toMatchObject({ kind: 'urssaf' });
    expect(p.get(byLabel('POSTE').id)).toMatchObject({ kind: 'new_expense', category: 'transport', supplier: 'La Poste' });

    await applyProposal(store, vir, p.get(vir.id)!);
    expect(store.get('invoices', d.id)!.status).toBe('paid');
    expect(recettes(store, 2026, store.get('workshop', 'workshop')!).totalCents).toBe(3500);

    const poste = byLabel('POSTE');
    await expect(applyProposal(store, poste, p.get(poste.id)!)).rejects.toThrow();
    const e = await store.insert('expenses', { date: '2026-12-16', supplier: 'La Poste', label: 'Envoi', category: 'transport', amountCents: 890, method: 'card' });
    await linkExpense(store, poste, e.id);
    await ignoreLine(store, byLabel('URSSAF'), 'urssaf');
    expect(store.all('bankLines').filter((l) => l.status === 'new')).toHaveLength(1);

    // La dépense liée n'est plus reproposée, le paiement se défait avec l'opération
    await undoLine(store, store.get('bankLines', vir.id)!);
    expect(store.get('invoices', d.id)!.payments).toHaveLength(0);
    expect(store.get('invoices', d.id)!.status).toBe('issued');
    expect(store.get('bankLines', vir.id)!.status).toBe('new');
  });
});

describe('dépense supprimée alors qu’elle était rapprochée', () => {
  it('l’opération se lit « à traiter », et redevient rapprochée si la suppression est annulée', async () => {
    await importStatement(store, parseBankStatement('Date;Libellé;Montant\n16/12/2026;CB LA POSTE 15/12;-8,90\n'));
    const line = store.all('bankLines')[0]!;
    const e = await store.insert('expenses', { date: '2026-12-16', supplier: 'La Poste', label: 'Envoi', category: 'transport', amountCents: 890, method: 'card' });
    await linkExpense(store, line, e.id);
    expect(liveBankLines(store)[0]!.status).toBe('matched');
    expect(pendingCount(store)).toBe(0);

    await store.remove('expenses', e.id);
    const live = liveBankLines(store)[0]!;
    expect(live).toMatchObject({ status: 'new', expenseId: undefined });
    expect(pendingCount(store)).toBe(1);
    // Rien n'est écrit : la ligne stockée garde son rapprochement.
    expect(store.get('bankLines', line.id)).toMatchObject({ status: 'matched', expenseId: e.id });
    // L'opération se rapproche d'une autre dépense ; l'ancien lien ne traîne pas.
    expect(proposals(store, liveBankLines(store)).get(line.id)).toMatchObject({ kind: 'new_expense' });

    // « Annuler » de la suppression : le rapprochement revient.
    await store.update('expenses', e.id, { deletedAt: undefined });
    expect(liveBankLines(store)[0]).toMatchObject({ status: 'matched', expenseId: e.id });
    expect(pendingCount(store)).toBe(0);
  });
});

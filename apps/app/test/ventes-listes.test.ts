import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalStore } from '@orfesync/db-local';
import { useData } from '@/lib/data';
import { saveWorkshop } from '@/lib/domain/workshop';
import { clientActivity, saveClient } from '@/lib/domain/clients';
import {
  daysLate,
  deleteDraft,
  depositFromQuote,
  displayStatus,
  draftCreditNote,
  invoiceFromQuote,
  invoiceSummaries,
  issueDocument,
  netBalance,
  recordPayment,
  restoreDraft,
  saveDraft,
  workshopOrDefault,
} from '@/lib/domain/invoices';
import { createOrder, dueLabel, orderBalances, orderProgress } from '@/lib/domain/orders';

let store: LocalStore;
let n = 0;
const AT = new Date('2026-11-02T10:00:00Z');
const line = (cents: number) => [{ label: 'Bague', nature: 'sale' as const, qty: 1, unitPriceCents: cents }];

beforeEach(async () => {
  store = await LocalStore.open(`test-ventes-${++n}`, 'dev1');
  useData.setState({ store, deviceId: 'dev1', accountId: 'acc', status: 'open' });
  await store.insert('deviceSeries', { letter: 'A', label: 'Test' });
  await saveWorkshop(store, { raisonSociale: 'Atelier des Lices', siret: '12345678900012', address: { line1: '3 rue des Orfèvres', postalCode: '13001', city: 'Marseille' } });
});

async function scenario() {
  const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Durand', firstName: 'Camille' });
  const other = await saveClient(store, undefined, { kind: 'b2c', name: 'Martin' });
  // Facture en retard, payée en partie.
  const late = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, dueAt: '2026-11-15', lines: line(20000) });
  await issueDocument(store, late.id, {}, AT);
  await recordPayment(store, late.id, { at: '2026-11-03', amountCents: 5000, method: 'card' });
  // Devis → acompte payé → facture de solde.
  const q = await saveDraft(store, undefined, { kind: 'quote', clientId: c.id, lines: line(100000) });
  await issueDocument(store, q.id, {}, AT);
  const dep = await depositFromQuote(store, q.id, 30);
  await issueDocument(store, dep.id, {}, AT);
  await recordPayment(store, dep.id, { at: '2026-11-04', amountCents: 30000, method: 'transfer' });
  const inv = await invoiceFromQuote(store, q.id);
  await issueDocument(store, inv.id, {}, AT);
  // Facture soldée par avoir, chez l'autre cliente.
  const f = await saveDraft(store, undefined, { kind: 'invoice', clientId: other.id, lines: line(8000) });
  await issueDocument(store, f.id, {}, AT);
  const cn = await draftCreditNote(store, f.id);
  await issueDocument(store, cn.id, {}, AT);
  // Devis en attente et brouillon.
  const q2 = await saveDraft(store, undefined, { kind: 'quote', clientId: other.id, lines: line(5000) });
  await issueDocument(store, q2.id, {}, AT);
  await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, lines: line(1000) });
  return { c, other, late, inv };
}

describe('invoiceSummaries', () => {
  it('donne les mêmes statuts et soldes que displayStatus / netBalance', async () => {
    await scenario();
    const all = store.all('invoices');
    const w = workshopOrDefault(store);
    const today = '2026-12-12';
    const s = invoiceSummaries(all, w, today);
    expect(s.size).toBe(all.length);
    for (const r of all) {
      expect(s.get(r.id)!.status).toBe(displayStatus(r, all, w, today));
      if (r.status !== 'draft' && r.kind !== 'quote') expect(s.get(r.id)!.balanceCents).toBe(netBalance(r, all, w));
    }
    expect(new Set([...s.values()].map((x) => x.status))).toEqual(new Set(['overdue', 'quote_done', 'paid', 'credited', 'refund_due', 'quote', 'draft']));
  });

  it('daysLate compte les jours après l’échéance', () => {
    expect(daysLate('2026-12-01', '2026-12-12')).toBe(11);
    expect(daysLate('2026-12-12', '2026-12-12')).toBe(0);
    expect(daysLate(undefined, '2026-12-12')).toBe(0);
  });
});

describe('clientActivity', () => {
  it('reste dû, retard, total facturé, dernier achat, devis et commandes', async () => {
    const { c, other } = await scenario();
    await createOrder(store, { clientId: c.id, type: 'repair', title: 'Chaîne', dueDate: '2026-12-01' });
    const all = store.all('invoices');
    const today = '2026-12-12';
    const act = clientActivity(all, store.all('orders'), invoiceSummaries(all, workshopOrDefault(store), today), today);
    const a = act.get(c.id)!;
    expect(a.dueCents).toBe(15000 + 70000);
    expect(a.overdue).toBe(true);
    expect(a.spentCents).toBe(20000 + 100000);
    expect(a.lastPurchaseAt).toBe('2026-11-02');
    expect(a.openOrders).toBe(1);
    expect(a.lateOrders).toBe(1);
    const b = act.get(other.id)!;
    expect(b.dueCents).toBe(0);
    expect(b.spentCents).toBe(0);
    expect(b.pendingQuotes).toBe(1);
  });
});

describe('commandes', () => {
  it('avancement, date promise et reste à encaisser', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Roux' });
    const o = await createOrder(store, { clientId: c.id, type: 'repair', title: 'Chaîne', dueDate: '2026-12-10' });
    const p = orderProgress(o, '2026-12-12');
    expect(p).toMatchObject({ done: 0, total: 4, next: 'Diagnostic', daysLeft: -2, late: true });
    expect(dueLabel(p.daysLeft)).toBe('2 j de retard');
    expect(dueLabel(0)).toBe('aujourd’hui');
    expect(dueLabel(3)).toBe('dans 3 j');
    expect(orderProgress({ ...o, status: 'delivered' }, '2026-12-12').late).toBe(false);
    const d = await saveDraft(store, undefined, { kind: 'invoice', clientId: c.id, orderId: o.id, lines: line(4500) });
    await issueDocument(store, d.id, {}, AT);
    const all = store.all('invoices');
    const bal = orderBalances(store.all('orders'), all, invoiceSummaries(all, workshopOrDefault(store)));
    expect(bal.get(o.id)).toBe(4500);
  });
});

describe('restoreDraft', () => {
  it('fait revenir un brouillon supprimé et son lien à la commande', async () => {
    const c = await saveClient(store, undefined, { kind: 'b2c', name: 'Roux' });
    const o = await createOrder(store, { clientId: c.id, type: 'custom', title: 'Bague' });
    const q = await saveDraft(store, undefined, { kind: 'quote', clientId: c.id, orderId: o.id, lines: line(1000) });
    expect(store.get('orders', o.id)!.quoteId).toBe(q.id);
    const before = store.get('invoices', q.id)!;
    await deleteDraft(store, q.id);
    expect(store.get('invoices', q.id)).toBeUndefined();
    expect(store.get('orders', o.id)!.quoteId).toBeUndefined();
    await restoreDraft(store, before);
    expect(store.get('invoices', q.id)).toBeDefined();
    expect(store.get('orders', o.id)!.quoteId).toBe(q.id);
  });
});

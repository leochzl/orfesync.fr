import { describe, expect, it } from 'vitest';
import type { InvoiceRecord } from '@orfesync/db-local';
import { displayStatus, reminderDue } from './invoices';
import { effectivePrices, MANUAL_SOURCE, type PriceRow } from './metal-prices';

const base = { createdAt: '', updatedAt: '', hlc: '', deviceId: '' };
const inv = (p: Partial<InvoiceRecord> = {}) =>
  ({
    ...base, id: 'f1', kind: 'invoice', series: 'A', number: 'A-2026-0001', issuedAt: '2026-11-01', dueAt: '2026-12-01', status: 'issued',
    lines: [{ label: 'Bague', nature: 'sale', qty: 1, unitPriceCents: 10000 }], payments: [], ...p,
  }) as InvoiceRecord;
const w = { vatRegime: 'franchise' as const };
const due = (rec: InvoiceRecord, today: string) => reminderDue(rec, [rec], w, today);

describe('relances : une seule règle (fiche facture et Ma journée)', () => {
  it('« En retard » dès J+1, mais relance n° 1 seulement à J+7', () => {
    const f = inv();
    expect(displayStatus(f, [f], w, '2026-12-02')).toBe('overdue');
    expect(due(f, '2026-12-02')).toBeNull();
    expect(due(f, '2026-12-07')).toBeNull();
    expect(due(f, '2026-12-08')).toMatchObject({ level: 1, daysOverdue: 7 });
  });
  it('plus rien une fois envoyée, puis n° 2 à J+15 et n° 3 à J+30', () => {
    const f = inv({ remindersSent: ['2026-12-08T09:00:00.000Z'] });
    expect(due(f, '2026-12-10')).toBeNull();
    expect(due(f, '2026-12-16')).toMatchObject({ level: 2 });
    const g = inv({ remindersSent: ['2026-12-08T09:00:00.000Z', '2026-12-16T09:00:00.000Z'] });
    expect(due(g, '2026-12-30')).toBeNull();
    expect(due(g, '2026-12-31')).toMatchObject({ level: 3, nextOn: null });
  });
  it('une relance envoyée en retard couvre le palier passé', () => {
    const f = inv({ remindersSent: ['2026-12-21T09:00:00.000Z'] }); // 1re relance à J+20
    expect(due(f, '2026-12-21')).toBeNull();
    expect(due(f, '2026-12-31')).toMatchObject({ level: 2 });
  });
  it('rien pour une facture soldée', () => {
    expect(due(inv({ payments: [{ at: '2026-12-05', amountCents: 10000, method: 'transfer' }] }), '2026-12-20')).toBeNull();
  });
});

describe('cours des métaux : le plus récent l’emporte', () => {
  const auto: PriceRow[] = [{ metal: 'au', date: '2026-12-10', pricePerGramCents: 7200, source: 'serveur' }];
  it('saisie plus récente ou du même jour : la saisie', () => {
    expect(effectivePrices(auto, { au: { pricePerGramCents: 7000, date: '2026-12-11' } }).au).toMatchObject({ pricePerGramCents: 7000, source: MANUAL_SOURCE });
    expect(effectivePrices(auto, { au: { pricePerGramCents: 7000, date: '2026-12-10' } }).au?.source).toBe(MANUAL_SOURCE);
  });
  it('cours automatique plus récent : l’automatique', () => {
    expect(effectivePrices(auto, { au: { pricePerGramCents: 7000, date: '2026-12-09' } }).au?.pricePerGramCents).toBe(7200);
  });
  it('sans cours automatique : la saisie ; sans rien : aucun cours', () => {
    expect(effectivePrices([], { ag: { pricePerGramCents: 95, date: '2026-01-01' } }).ag?.pricePerGramCents).toBe(95);
    expect(effectivePrices(auto, undefined).ag).toBeUndefined();
  });
});

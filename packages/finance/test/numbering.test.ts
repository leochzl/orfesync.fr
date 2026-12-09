import { describe, expect, it } from 'vitest';
import { checkContinuity, formatNumber, nextSeq, parseNumber } from '../src';

describe('numérotation des documents', () => {
  it('formate selon le type, la série et l\'année', () => {
    expect(formatNumber('invoice', 'A', 2026, 1)).toBe('F-A-2026-0001');
    expect(formatNumber('credit_note', 'A', 2026, 1)).toBe('AV-A-2026-0001');
    expect(formatNumber('quote', 'A', 2026, 1)).toBe('DV-A-2026-0001');
    expect(formatNumber('deposit', 'A', 2026, 1)).toBe('AC-A-2026-0001');
    expect(formatNumber('invoice', 'B2', 2026, 12_345)).toBe('F-B2-2026-12345');
  });

  it('refuse les séries, années et numéros invalides', () => {
    expect(() => formatNumber('invoice', 'A-B', 2026, 1)).toThrow(RangeError);
    expect(() => formatNumber('invoice', 'A', 26, 1)).toThrow(RangeError);
    expect(() => formatNumber('invoice', 'A', 2026, 0)).toThrow(RangeError);
  });

  it('relit un numéro', () => {
    expect(parseNumber('AV-A-2026-0003')).toEqual({ kind: 'credit_note', series: 'A', year: 2026, seq: 3 });
    expect(parseNumber('n° 12')).toBeNull();
  });

  it('propose le numéro suivant par type, série et année', () => {
    const existing = ['F-A-2026-0001', 'F-A-2026-0002', 'F-B-2026-0007', 'AV-A-2026-0001', 'F-A-2025-0099', 'n/a'];
    expect(nextSeq(existing, 'invoice', 'A', 2026)).toBe(3);
    expect(nextSeq(existing, 'invoice', 'B', 2026)).toBe(8);
    expect(nextSeq(existing, 'credit_note', 'A', 2026)).toBe(2);
    expect(nextSeq(existing, 'invoice', 'A', 2027)).toBe(1);
  });
});

describe('continuité de la numérotation', () => {
  it('ne signale rien pour une suite continue', () => {
    expect(checkContinuity(['F-A-2026-0002', 'F-A-2026-0001', 'AV-A-2026-0001'])).toEqual({ ok: true, issues: [], invalid: [] });
  });

  it('détecte un trou, un doublon et un numéro illisible', () => {
    const r = checkContinuity([
      'F-A-2026-0001',
      'F-A-2026-0002',
      'F-A-2026-0004',
      'F-A-2026-0002',
      'AV-A-2026-0001',
      'F-B-2026-0002',
      'F-A-2025-0001',
      'brouillon',
    ]);
    expect(r.ok).toBe(false);
    expect(r.invalid).toEqual(['brouillon']);
    expect(r.issues).toEqual([
      { kind: 'invoice', series: 'A', year: 2026, missing: [3], duplicates: [2] },
      { kind: 'invoice', series: 'B', year: 2026, missing: [1], duplicates: [] },
    ]);
  });
});

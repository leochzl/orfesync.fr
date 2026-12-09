import { describe, expect, it } from 'vitest';
import { CSV_HEADERS, appendEntry, formatDateTimeFr, formatEuros, formatGrams, reversalDraft, toCsv, type RegistryDraft, type RegistryEntry } from '../src';
import { fournisseur, particuliere } from './fixtures';

const base: RegistryDraft = {
  at: '2026-03-01T09:05:00.000Z',
  direction: 'in',
  nature: 'purchase_individual',
  movementId: 'm1',
  designation: 'Lot de vieux bijoux',
  metal: 'au',
  fineness: 750,
  weightMg: 12_345,
  hallmarks: 'tête d’aigle',
  counterparty: particuliere,
  priceCents: 45_050,
  payment: 'cheque',
  docRef: 'RA-2026-001',
};

function build(): RegistryEntry[] {
  const out: RegistryEntry[] = [];
  out.push(appendEntry(out, base, { id: 'A1', series: 'A' }));
  out.push(
    appendEntry(out, { ...base, at: '2026-02-01T10:00:00Z', nature: 'purchase', counterparty: fournisseur, hallmarks: undefined, priceCents: undefined, payment: undefined, docRef: undefined, designation: 'Fil; "argent"' }, { id: 'B1', series: 'B' }),
  );
  out.push(appendEntry(out, reversalDraft(out[0]!, '2026-03-02T10:00:00Z'), { id: 'A2', series: 'A' }));
  return out;
}

describe('toCsv', () => {
  const csv = toCsv(build());
  const lines = csv.slice(1).split('\r\n');

  it('BOM UTF-8, séparateur ;, en-têtes français, CRLF final', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toBe(CSV_HEADERS.join(';'));
    expect(lines[0]).toBe(
      "N°;Date;Sens;Nature;Désignation;Métal;Titre (‰);Poids (g);Contrepartie;Adresse;Pièce d'identité;Prix (€);Paiement;Document;Empreinte",
    );
    expect(csv.endsWith('\r\n')).toBe(true);
    expect(lines).toHaveLength(5); // en-tête + 3 écritures + ligne vide finale
  });
  it('lignes triées par date, décimales à virgule, date JJ/MM/AAAA HH:mm (heure de Paris)', () => {
    const cols = lines[2]!.split(';');
    expect(cols.slice(0, 14)).toEqual([
      'A-1',
      '01/03/2026 10:05',
      'Entrée',
      'Achat à un particulier',
      'Lot de vieux bijoux (poinçons : tête d’aigle)',
      'Or',
      '750',
      '12,35',
      'Claire Exemple',
      '2 rue des Lilas, 13005 Marseille',
      "Carte nationale d'identité n° X12345678 (Préfecture 13, 2020-05-01)",
      '450,50',
      'Chèque',
      'RA-2026-001',
    ]);
    expect(cols[14]).toMatch(/^[0-9a-f]{64}$/);
  });
  it('échappe les guillemets et points-virgules ; champs vides', () => {
    expect(lines[1]).toContain('"Fil; ""argent"""');
    expect(lines[1]).toContain(';;;;'); // pièce, prix, paiement, document vides
  });
  it('signale la contre-écriture', () => {
    expect(lines[3]).toContain('[Annule A-1] Lot de vieux bijoux');
    expect(lines[3]!.split(';')[2]).toBe('Sortie');
  });
  it('neutralise les formules dans les champs libres', () => {
    const e = appendEntry([], { ...base, designation: '=HYPERLINK("x")', counterparty: { kind: 'anonymous', name: '@moi' } }, { id: 'X', series: 'X' });
    const out = toCsv([e]);
    expect(out).toContain(`"'=HYPERLINK(""x"")`);
    expect(out).toContain(";'@moi;");
  });
  it('contre-écriture dont l’original est absent (purgé) : id brut', () => {
    const r = build()[2]!;
    expect(toCsv([r])).toContain('[Annule A1]');
  });
  it('fuseau horaire paramétrable', () => {
    expect(toCsv(build(), { timeZone: 'UTC' })).toContain('01/03/2026 09:05');
  });
});

describe('formats', () => {
  it('formatGrams : 2 décimales, arrondi', () => {
    expect(formatGrams(12_345)).toBe('12,35');
    expect(formatGrams(1_005)).toBe('1,01');
    expect(formatGrams(0)).toBe('0,00');
    expect(formatGrams(999)).toBe('1,00');
  });
  it('formatEuros', () => {
    expect(formatEuros(1_250)).toBe('12,50');
    expect(formatEuros(5)).toBe('0,05');
    expect(formatEuros(-1_250)).toBe('-12,50');
  });
  it('formatDateTimeFr', () => {
    expect(formatDateTimeFr('2026-07-14T22:30:00Z')).toBe('15/07/2026 00:30'); // heure d'été
    expect(formatDateTimeFr('2026-01-14T22:30:00+01:00')).toBe('14/01/2026 22:30');
    expect(formatDateTimeFr('2026-01-14T08:07:00')).toBe('14/01/2026 08:07'); // sans fuseau : tel quel
    expect(formatDateTimeFr('2026-01-14')).toBe('14/01/2026 00:00');
    expect(formatDateTimeFr('n’importe quoi')).toBe('n’importe quoi');
    expect(formatDateTimeFr('2026-99-99T99:99:99Z')).toBe('99/99/2026 99:99');
  });
});

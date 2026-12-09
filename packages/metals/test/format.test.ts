import { describe, expect, it } from 'vitest';
import { NBSP, NNBSP, formatCents, formatGrams, parseEurosToCents, parseGramsToMg } from '../src';

describe('formatage des poids', () => {
  it('affiche des grammes à deux décimales', () => {
    expect(formatGrams(12_400)).toBe(`12,40${NBSP}g`);
    expect(formatGrams(0)).toBe(`0,00${NBSP}g`);
    expect(formatGrams(5)).toBe(`0,01${NBSP}g`);
  });

  it('sépare les milliers par une espace fine insécable', () => {
    expect(formatGrams(1_234_500)).toBe(`1${NNBSP}234,50${NBSP}g`);
  });

  it('accepte un nombre de décimales réglé', () => {
    expect(formatGrams(12_345, 3)).toBe(`12,345${NBSP}g`);
    expect(formatGrams(12_345, 1)).toBe(`12,3${NBSP}g`);
    expect(formatGrams(12_500, 0)).toBe(`13${NBSP}g`);
    expect(formatGrams(12_345, 4)).toBe(`12,3450${NBSP}g`);
  });

  it('affiche un poids négatif (perte, écart)', () => {
    expect(formatGrams(-360)).toBe(`-0,36${NBSP}g`);
    expect(formatGrams(-4)).toBe(`0,00${NBSP}g`);
  });
});

describe('formatage des montants', () => {
  it('affiche des euros à la française', () => {
    expect(formatCents(123_450)).toBe(`1${NNBSP}234,50${NBSP}€`);
    expect(formatCents(5)).toBe(`0,05${NBSP}€`);
    expect(formatCents(1_234_567_89)).toBe(`1${NNBSP}234${NNBSP}567,89${NBSP}€`);
  });

  it('affiche un montant négatif (avoir)', () => {
    expect(formatCents(-1_250)).toBe(`-12,50${NBSP}€`);
  });
});

describe('saisie des poids', () => {
  it('lit une virgule ou un point', () => {
    expect(parseGramsToMg('12,4')).toBe(12_400);
    expect(parseGramsToMg('12.4')).toBe(12_400);
    expect(parseGramsToMg('12')).toBe(12_000);
    expect(parseGramsToMg(',5')).toBe(500);
    expect(parseGramsToMg('12,')).toBe(12_000);
  });

  it('tolère espaces, milliers et unité', () => {
    expect(parseGramsToMg(' 12,4 g ')).toBe(12_400);
    expect(parseGramsToMg(`1${NNBSP}234,5`)).toBe(1_234_500);
    expect(parseGramsToMg('3G')).toBe(3_000);
  });

  it('arrondit au milligramme', () => {
    expect(parseGramsToMg('0,0004')).toBe(0);
    expect(parseGramsToMg('0,0005')).toBe(1);
    expect(parseGramsToMg('1,23449')).toBe(1_234);
  });

  it('refuse une saisie invalide', () => {
    for (const s of ['', ' ', 'abc', '12,4,5', '1.234,5', '-3', 'g', '12 kg', ',']) {
      expect(parseGramsToMg(s)).toBeNull();
    }
    expect(parseGramsToMg(undefined as unknown as string)).toBeNull();
    expect(parseGramsToMg('9'.repeat(20))).toBeNull();
  });
});

describe('saisie des montants', () => {
  it('lit des euros en centimes', () => {
    expect(parseEurosToCents('12,5')).toBe(1_250);
    expect(parseEurosToCents('12.50')).toBe(1_250);
    expect(parseEurosToCents('684')).toBe(68_400);
    expect(parseEurosToCents('1 234,56 €')).toBe(123_456);
    expect(parseEurosToCents('10 euros')).toBe(1_000);
  });

  it('arrondit au centime', () => {
    expect(parseEurosToCents('0,125')).toBe(13);
    expect(parseEurosToCents('0,124')).toBe(12);
  });

  it('refuse une saisie invalide', () => {
    expect(parseEurosToCents('douze')).toBeNull();
    expect(parseEurosToCents('-5')).toBeNull();
    expect(parseEurosToCents('€')).toBeNull();
  });
});

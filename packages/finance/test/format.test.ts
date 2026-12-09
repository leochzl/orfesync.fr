import { describe, expect, it } from 'vitest';
import { NBSP, NNBSP, formatDecimalComma, formatEuros, formatPct } from '../src';

describe('formatage des montants', () => {
  it('formate les euros à la française', () => {
    expect(formatEuros(123_456)).toBe(`1${NNBSP}234,56${NBSP}€`);
    expect(formatEuros(5)).toBe(`0,05${NBSP}€`);
    expect(formatEuros(0)).toBe(`0,00${NBSP}€`);
    expect(formatEuros(100_000_000)).toBe(`1${NNBSP}000${NNBSP}000,00${NBSP}€`);
  });

  it('garde le signe des montants négatifs (avoirs)', () => {
    expect(formatEuros(-150_000)).toBe(`-1${NNBSP}500,00${NBSP}€`);
    expect(formatDecimalComma(-1_230)).toBe('-12,30');
  });

  it('refuse un montant en centimes non entier', () => {
    expect(() => formatEuros(12.5)).toThrow(RangeError);
  });

  it('formate un montant pour tableur et un pourcentage', () => {
    expect(formatDecimalComma(123_456)).toBe('1234,56');
    expect(formatDecimalComma(7)).toBe('0,07');
    expect(formatPct(12.15)).toBe(`12,15${NBSP}%`);
  });
});

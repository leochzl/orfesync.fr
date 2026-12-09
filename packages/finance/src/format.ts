import type { Cents } from './types';
import { NBSP, NNBSP } from './util';

function decimalParts(cents: Cents): { negative: boolean; intPart: string; frac: string } {
  if (!Number.isInteger(cents)) throw new RangeError(`Montant en centimes non entier : ${cents}`);
  const negative = cents < 0;
  const digits = String(Math.abs(cents)).padStart(3, '0');
  return { negative, intPart: digits.slice(0, -2), frac: digits.slice(-2) };
}

/** 123456 → « 1 234,56 € » (espace fine insécable pour les milliers, insécable avant €), à la française. */
export function formatEuros(cents: Cents): string {
  const { negative, intPart, frac } = decimalParts(cents);
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  return `${negative ? '-' : ''}${grouped},${frac}${NBSP}€`;
}

/** 123456 → « 1234,56 » (export tableur : virgule décimale, sans séparateur de milliers ni symbole). */
export function formatDecimalComma(cents: Cents): string {
  const { negative, intPart, frac } = decimalParts(cents);
  return `${negative ? '-' : ''}${intPart},${frac}`;
}

/** 12.15 → « 12,15 % ». */
export function formatPct(pct: number): string {
  return `${String(pct).replace('.', ',')}${NBSP}%`;
}

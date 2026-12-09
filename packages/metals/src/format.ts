import { NBSP, NNBSP } from './labels';
import type { Cents, Mg } from './types';

/** Arrondi « demi vers le haut » en valeur absolue (symétrique pour les négatifs). */
function roundHalfAway(x: number): number {
  return Math.sign(x) * Math.round(Math.abs(x));
}

/** Formate un entier exprimé en 10^-decimals unités : (123450, 2) → « 1 234,50 ». */
function formatScaled(scaled: number, decimals: number): string {
  const negative = scaled < 0;
  const digits = String(Math.abs(scaled)).padStart(decimals + 1, '0');
  const intPart = digits.slice(0, digits.length - decimals);
  const frac = digits.slice(digits.length - decimals);
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NNBSP);
  return `${negative ? '-' : ''}${grouped}${decimals > 0 ? `,${frac}` : ''}`;
}

/** « 12,40 g » (milligrammes → grammes, `decimals` décimales, arrondi au plus proche). */
export function formatGrams(mg: Mg, decimals = 2): string {
  const d = Math.max(0, Math.floor(decimals));
  const scaled = d <= 3 ? roundHalfAway(mg / 10 ** (3 - d)) : Math.round(mg) * 10 ** (d - 3);
  return `${formatScaled(scaled, d)}${NBSP}g`;
}

/** « 1 234,50 € » */
export function formatCents(cents: Cents): string {
  return `${formatScaled(roundHalfAway(cents), 2)}${NBSP}€`;
}

/**
 * Lit un décimal saisi (virgule ou point, espaces de milliers tolérés, suffixe d'unité facultatif)
 * et le convertit en entier de 10^-decimals unités, arrondi demi vers le haut. null si invalide ou négatif.
 */
function parseScaled(input: string, decimals: number, unit: RegExp): number | null {
  if (typeof input !== 'string') return null;
  const s = input.replace(/\s/g, '').replace(unit, '');
  const m = /^(\d*)(?:[.,](\d*))?$/.exec(s);
  if (!m) return null;
  const intPart = m[1] ?? '';
  const fracPart = m[2] ?? '';
  if (intPart === '' && fracPart === '') return null;
  const padded = (fracPart + '0'.repeat(decimals + 1)).slice(0, decimals + 1);
  let value = Number(intPart || '0') * 10 ** decimals + Number(padded.slice(0, decimals) || '0');
  if (padded.charAt(decimals) >= '5') value += 1;
  return Number.isSafeInteger(value) ? value : null;
}

/** « 12,4 » → 12400 mg ; accepte « 12.4 », « 12,4 g », « 1 234,5 ». null si invalide. */
export function parseGramsToMg(input: string): Mg | null {
  return parseScaled(input, 3, /g$/i);
}

/** « 12,5 » → 1250 centimes ; accepte « 12.50 », « 12,50 € », « 1 234,5 ». null si invalide. */
export function parseEurosToCents(input: string): Cents | null {
  return parseScaled(input, 2, /(€|eur|euros?)$/i);
}

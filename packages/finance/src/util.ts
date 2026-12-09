import type { IsoDate } from './types';

export const NBSP = ' ';
export const NNBSP = ' ';

/** Arrondi symétrique (demi vers l'extérieur) : un avoir est l'exact opposé d'une facture. */
export function roundHalfAway(x: number): number {
  const r = Math.sign(x) * Math.round(Math.abs(x));
  return r === 0 ? 0 : r;
}

/** Convertit un pourcentage (ex. 12.3) en points de base entiers (1230) pour éviter les erreurs flottantes. */
export function pctToBp(pct: number): number {
  return Math.round(pct * 100);
}

/** Applique un taux en points de base à un montant en centimes. */
export function applyBp(cents: number, bp: number): number {
  return roundHalfAway((cents * bp) / 10_000);
}

export function applyPct(cents: number, pct: number): number {
  return applyBp(cents, pctToBp(pct));
}

export function neg(x: number): number {
  return x === 0 ? 0 : -x;
}

/** Répartit `amount` au prorata de deux poids ; la somme des parts vaut exactement `amount`. */
export function splitProrata(amount: number, a: number, b: number): [number, number] {
  const total = a + b;
  if (total === 0) return [amount, 0];
  const first = roundHalfAway((amount * a) / total);
  return [first, amount - first];
}

export function day(d: IsoDate): IsoDate {
  return d.slice(0, 10);
}

export function toUtcMs(d: IsoDate): number {
  const [y, m, dd] = day(d).split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, dd);
}

export function fromUtcMs(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: IsoDate, n: number): IsoDate {
  return fromUtcMs(toUtcMs(d) + n * 86_400_000);
}

export function diffDays(a: IsoDate, b: IsoDate): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / 86_400_000);
}

export function inRange(d: IsoDate, from: IsoDate, to: IsoDate): boolean {
  const x = day(d);
  return x >= day(from) && x <= day(to);
}

export function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isoOf(year: number, month: number, dayOfMonth: number): IsoDate {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
}

/** « 2026-03-05 » → « 05/03/2026 ». */
export function formatDateFr(d: IsoDate): string {
  const [y, m, dd] = day(d).split('-');
  return `${dd}/${m}/${y}`;
}

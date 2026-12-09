import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { fr } from 'date-fns/locale';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));
export const fmtDate = (d?: Date | string | null, p = 'd MMM yyyy') => (d ? format(new Date(d), p, { locale: fr }) : '—');
export const fmtRelative = (d?: Date | string | null) => (d ? formatDistanceToNowStrict(new Date(d), { locale: fr, addSuffix: true }) : '—');
const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const nb = new Intl.NumberFormat('fr-FR');
export const euros = (v: number) => eur0.format(Math.round(v));
export const num = (v: number) => nb.format(v);
export const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
/** Jours entiers restants avant une date (négatif si passée). */
export const daysUntil = (d: Date | string | null | undefined) => (d ? Math.ceil((new Date(d).getTime() - Date.now()) / 864e5) : null);
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n > 1 ? many : one}`;

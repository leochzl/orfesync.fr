import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNowStrict, parseISO } from 'date-fns';
import { fr } from 'date-fns/locale';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const eur0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const money = (cents: number | undefined) => eur.format((cents ?? 0) / 100);
export const moneyRound = (cents: number | undefined) => eur0.format((cents ?? 0) / 100);
export const euros = (v: number) => eur.format(v);
export const euros0 = (v: number) => eur0.format(v);
export const toCents = (input: string | number) => Math.round(Number(String(input).replace(',', '.')) * 100) || 0;

export const today = () => format(new Date(), 'yyyy-MM-dd');
export const fmtDate = (iso?: string, pattern = 'd MMM yyyy') => (iso ? format(parseISO(iso), pattern, { locale: fr }) : '—');
export const fmtTime = (iso?: string) => (iso ? format(parseISO(iso), 'HH:mm') : '');
export const fmtRelative = (iso?: string) => (iso ? formatDistanceToNowStrict(parseISO(iso), { locale: fr, addSuffix: true }) : '—');

export const fullName = (p?: { firstName?: string; name?: string }) => (p ? `${p.firstName ?? ''} ${p.name ?? ''}`.trim() : '');

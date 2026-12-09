import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
export const cn = (...c: ClassValue[]) => twMerge(clsx(c));
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.orfesync.fr';
/** Inscription (essai gratuit, sans carte bancaire) : dans l'app. */
export const SIGNUP_URL = `${APP_URL}/inscription`;
export const euros0 = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);

/** Mêmes calculs que la grille CSS (--wrap, --colw, --edge), en pixels. */
export function grid() {
  const vw = document.documentElement.clientWidth;
  const gut = vw >= 1024 ? 56 : vw >= 768 ? 40 : 20;
  const cols = vw >= 1024 ? 12 : vw >= 768 ? 8 : 4;
  const wrap = Math.min(1320, vw - 2 * gut);
  return { vw, cols, wrap, colw: wrap / cols, edge: (vw - wrap) / 2 };
}

const DAY_MS = 86_400_000;

/** Jour civil (AAAA-MM-JJ, ou les 10 premiers caractères d'une date ISO) → jours depuis l'époque, sans fuseau. */
export function dayNumber(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!m) throw new Error(`Date invalide : ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS;
}

/** Nombre de jours de `from` à `to` (négatif si `to` est passé). */
export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

import type { AccountRow } from '@/server/data';
import { daysUntil } from './utils';

/** Filtres de la liste Ateliers (clé d'URL → libellé + prédicat). */
export const ACCOUNT_FILTERS: { key: string; label: string; test: (r: AccountRow) => boolean }[] = [
  { key: 'tous', label: 'Tous', test: (r) => r.role !== 'admin' },
  { key: 'trialing', label: 'En essai', test: (r) => r.state === 'trialing' },
  { key: 'fin-essai', label: 'Fin d’essai < 7 j', test: (r) => r.state === 'trialing' && (daysUntil(r.trialEnd) ?? 99) <= 7 },
  { key: 'invited', label: 'Pas encore connectés', test: (r) => r.state === 'invited' || r.state === 'pending' },
  { key: 'active', label: 'Abonnés', test: (r) => r.state === 'active' || r.state === 'canceling' },
  { key: 'past_due', label: 'Impayés', test: (r) => r.state === 'past_due' },
  { key: 'inactive', label: 'Lecture seule', test: (r) => r.state === 'expired' || r.state === 'read_only' },
  { key: 'suspended', label: 'Suspendus', test: (r) => r.state === 'suspended' },
  { key: 'admins', label: 'Admins', test: (r) => r.role === 'admin' },
];

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
export function filterAccounts(rows: AccountRow[], statut: string, q: string) {
  const f = ACCOUNT_FILTERS.find((x) => x.key === statut) ?? ACCOUNT_FILTERS[0]!;
  const terms = norm(q.trim()).split(/\s+/).filter(Boolean);
  return rows.filter((r) => (q ? true : f.test(r)) && terms.every((t) => norm(`${r.name} ${r.email} ${r.workshopName ?? ''}`).includes(t)));
}

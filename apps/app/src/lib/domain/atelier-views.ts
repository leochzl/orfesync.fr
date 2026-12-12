import { isPrecious } from '@orfesync/metals';
import { OUTSIDE, type Movement } from '@orfesync/stock';
import type { MeltBatch, ProductionBatch, Purchase } from '@orfesync/db-local';

/**
 * Vues des listes Matière & atelier (docs/13_ERGONOMIE.md) : fonctions pures, sans base ni React,
 * appelées une fois par liste dans un `useMemo` (jamais par ligne).
 */

// ---------------------------------------------------------------- Périodes

export type PeriodKey = 'tout' | 'mois' | 'mois-prec' | '3mois' | 'annee' | 'annee-prec';
export const PERIOD_LABEL: Record<PeriodKey, string> = {
  tout: 'Toutes les dates',
  mois: 'Ce mois-ci',
  'mois-prec': 'Le mois dernier',
  '3mois': '3 derniers mois',
  annee: 'Cette année',
  'annee-prec': 'L’année dernière',
};
export const PERIOD_KEYS = Object.keys(PERIOD_LABEL) as PeriodKey[];

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
};

/** Bornes `[from, to)` en dates `yyyy-MM-dd` (heure locale de `now`) ; `tout` ou clé inconnue : pas de borne. */
export function periodRange(key: string, now = new Date()): { from?: string; to?: string } {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (key) {
    case 'mois': return { from: ymd(y, m, 1), to: ymd(y, m + 1, 1) };
    case 'mois-prec': return { from: ymd(y, m - 1, 1), to: ymd(y, m, 1) };
    case '3mois': return { from: ymd(y, m - 2, 1), to: ymd(y, m + 1, 1) };
    case 'annee': return { from: `${y}-01-01`, to: `${y + 1}-01-01` };
    case 'annee-prec': return { from: `${y - 1}-01-01`, to: `${y}-01-01` };
    default: return {};
  }
}

/** La date ISO (`at`) tombe dans la période. */
export function inPeriod(at: string, range: { from?: string; to?: string }): boolean {
  const d = at.slice(0, 10);
  return (!range.from || d >= range.from) && (!range.to || d < range.to);
}

// ---------------------------------------------------------------- Matières

/** Dernier mouvement par matière (contre-mouvements compris), en un seul passage du journal. */
export function lastMovementByMaterial(movements: readonly Pick<Movement, 'materialId' | 'at'>[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of movements) {
    if (!m.materialId) continue;
    const cur = out.get(m.materialId);
    if (!cur || m.at > cur) out.set(m.materialId, m.at);
  }
  return out;
}

/** Matière « dormante » : en stock mais sans mouvement depuis `days` jours (ou jamais). */
export function isDormant(lastAt: string | undefined, qty: number, now = new Date(), days = 180): boolean {
  if (qty <= 0) return false;
  if (!lastAt) return true;
  return now.getTime() - new Date(lastAt).getTime() > days * 86_400_000;
}

export type MovementDirection = 'in' | 'out' | 'internal' | 'correction';
export const DIRECTION_LABEL: Record<MovementDirection, string> = { in: 'Entrées', out: 'Sorties', internal: 'Transferts', correction: 'Corrections' };

/** Sens d'un mouvement pour le filtre du journal : inventaires et contre-mouvements = corrections. */
export function movementDirection(m: Pick<Movement, 'fromLocationId' | 'toLocationId' | 'nature' | 'reverses'>): MovementDirection {
  if (m.reverses || m.nature === 'adjustment') return 'correction';
  if (m.fromLocationId === OUTSIDE) return 'in';
  if (m.toLocationId === OUTSIDE) return 'out';
  return 'internal';
}

// ---------------------------------------------------------------- Achats

/**
 * Ce qui manque à un achat pour être complet (non annulé) : photos des objets en métal précieux
 * achetés à un particulier ou reçus d'une cliente. Le livre de police renvoie à la photo (docs/6 §2.2).
 */
export function purchaseMissing(p: Pick<Purchase, 'kind' | 'lines' | 'photoBlobIds' | 'cancelledAt'>): 'photos' | null {
  if (p.cancelledAt || p.kind === 'supplier') return null;
  if (!p.lines.some((l) => isPrecious(l.metal))) return null;
  return p.photoBlobIds?.length ? null : 'photos';
}

/** Poids total d'un achat (somme des pesées). */
export const purchaseWeightMg = (p: Pick<Purchase, 'lines'>) => p.lines.reduce((s, l) => s + (l.weightMg ?? 0), 0);

// ---------------------------------------------------------------- Brouillons (fonte, fabrication)

export interface DraftProgress {
  done: number;
  total: number;
  /** Prochaine étape à faire, en mots de l'atelier. */
  next?: string;
}

const progress = (steps: [boolean, string][]): DraftProgress => ({
  done: steps.filter(([ok]) => ok).length,
  total: steps.length,
  next: steps.find(([ok]) => !ok)?.[1],
});

/** Avance d'un lot de fonte en brouillon : entrées choisies, pesées, sortie pesée, titre obtenu. */
export function meltDraftProgress(b: Pick<MeltBatch, 'inputs' | 'output'>): DraftProgress {
  const inputs = b.inputs.filter((i) => i.materialId || i.pieceId);
  return progress([
    [inputs.length > 0, 'ajouter les entrées'],
    [inputs.length > 0 && b.inputs.every((i) => i.weightMg > 0), 'peser les entrées'],
    [!!b.output && b.output.weightMg > 0, 'peser la sortie'],
    [!!b.output?.fineness, 'indiquer le titre obtenu'],
  ]);
}

/** Avance d'un lot de fabrication en brouillon : modèle, quantités, matière pesée, temps passé. */
export function batchDraftProgress(b: Pick<ProductionBatch, 'modelId' | 'lines' | 'materialsUsed' | 'laborMinutes'>): DraftProgress {
  return progress([
    [!!b.modelId, 'choisir le modèle'],
    [b.lines.some((l) => l.qty > 0), 'indiquer les quantités'],
    [b.materialsUsed.some((m) => m.qty > 0), 'peser la matière'],
    [b.laborMinutes > 0, 'noter le temps passé'],
  ]);
}

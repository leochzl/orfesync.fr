import { OUTSIDE, WORKSHOP, type Movement, type StockLine } from './types';

export interface StockOptions {
  /** Compter la matière confiée par les clientes (`clientOwned`). Défaut : non. */
  includeClientOwned?: boolean;
}

/** Clé d'une ligne de stock matière. */
export function stockKey(materialId: string, locationId: string): string {
  return `${materialId}::${locationId}`;
}

function add(map: Map<string, StockLine>, key: string, qty: number, weightMg: number): void {
  const line = map.get(key) ?? { qty: 0, weightMg: 0 };
  line.qty += qty;
  line.weightMg += weightMg;
  map.set(key, line);
}

/**
 * Stock matière par emplacement, calculé à partir du journal (jamais saisi).
 * Clé `${materialId}::${locationId}`. Un mouvement retire de son départ et ajoute à son arrivée ;
 * `OUTSIDE` n'est jamais compté. Les contre-mouvements s'annulent avec leur original.
 * Les lignes revenues à zéro (qty et poids) sont retirées. Poids absent → 0.
 */
export function stockByLocation(
  movements: readonly Movement[],
  opts: StockOptions = {},
): Map<string, StockLine> {
  const map = new Map<string, StockLine>();
  for (const m of movements) {
    if (!m.materialId) continue;
    if (m.clientOwned && !opts.includeClientOwned) continue;
    const w = m.weightMg ?? 0;
    if (m.fromLocationId !== OUTSIDE) add(map, stockKey(m.materialId, m.fromLocationId), -m.qty, -w);
    if (m.toLocationId !== OUTSIDE) add(map, stockKey(m.materialId, m.toLocationId), m.qty, w);
  }
  for (const [key, line] of map) if (line.qty === 0 && line.weightMg === 0) map.delete(key);
  return map;
}

/**
 * Stock d'une matière : à un emplacement donné, ou au total de tous les emplacements (hors `OUTSIDE`).
 * Exclut par défaut la matière des clientes.
 */
export function materialStock(
  movements: readonly Movement[],
  materialId: string,
  opts: StockOptions & { locationId?: string } = {},
): StockLine {
  const total: StockLine = { qty: 0, weightMg: 0 };
  const counts = (loc: string) =>
    loc !== OUTSIDE && (opts.locationId === undefined || loc === opts.locationId);
  for (const m of movements) {
    if (m.materialId !== materialId) continue;
    if (m.clientOwned && !opts.includeClientOwned) continue;
    const w = m.weightMg ?? 0;
    if (counts(m.fromLocationId)) {
      total.qty -= m.qty;
      total.weightMg -= w;
    }
    if (counts(m.toLocationId)) {
      total.qty += m.qty;
      total.weightMg += w;
    }
  }
  return total;
}

export interface StockAlert {
  materialId: string;
  alertThreshold: number;
  qty: number;
  weightMg: number;
}

/**
 * Matières dont le stock à l'atelier (`WORKSHOP`, hors matière des clientes) a atteint ou passé
 * le seuil d'alerte (qty ≤ seuil, dans l'unité de la matière). Matières sans seuil ignorées.
 */
export function stockAlerts(
  materials: readonly { id: string; alertThreshold?: number | null }[],
  movements: readonly Movement[],
): StockAlert[] {
  const stock = stockByLocation(movements);
  const alerts: StockAlert[] = [];
  for (const mat of materials) {
    if (mat.alertThreshold == null) continue;
    const line = stock.get(stockKey(mat.id, WORKSHOP)) ?? { qty: 0, weightMg: 0 };
    if (line.qty <= mat.alertThreshold) {
      alerts.push({
        materialId: mat.id,
        alertThreshold: mat.alertThreshold,
        qty: line.qty,
        weightMg: line.weightMg,
      });
    }
  }
  return alerts;
}

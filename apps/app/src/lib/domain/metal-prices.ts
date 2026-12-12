import type { PreciousMetal } from '@orfesync/metals';
import type { Workshop } from '@orfesync/db-local';

/** Un cours : centimes d'euro par gramme de métal pur (fin), daté (AAAA-MM-JJ). */
export type PriceRow = { metal: PreciousMetal; date: string; pricePerGramCents: number; source: string; previousCents?: number };
export const MANUAL_SOURCE = 'saisie manuelle';

/**
 * Cours retenu pour chaque métal, entre le cours automatique (serveur, gardé en cache) et la saisie de l'atelier
 * (Réglages › Mes prix › Cours des métaux).
 *
 * Règle : **le cours le plus récent l'emporte** ; à date égale, la saisie manuelle l'emporte.
 * Une saisie sert donc tant qu'aucun cours automatique plus récent n'arrive ; « Revenir au cours automatique » l'efface.
 */
export function effectivePrices(automatic: readonly PriceRow[], manual: Workshop['manualPrices']): Partial<Record<PreciousMetal, PriceRow>> {
  const byMetal: Partial<Record<PreciousMetal, PriceRow>> = {};
  for (const r of automatic) byMetal[r.metal] = r;
  for (const [metal, m] of Object.entries(manual ?? {}) as [PreciousMetal, { pricePerGramCents: number; date: string } | undefined][]) {
    if (!m) continue;
    const cur = byMetal[metal];
    if (!cur || m.date >= cur.date) byMetal[metal] = { metal, date: m.date, pricePerGramCents: m.pricePerGramCents, source: MANUAL_SOURCE };
  }
  return byMetal;
}

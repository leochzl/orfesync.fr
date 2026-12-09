import type { RegistryParams } from './types';

/**
 * Paramètres datés du livre de police (docs/6_REGISTRES_LEGAUX.md §7).
 * ⚠️ Valeurs PROVISOIRES, à faire valider par le bureau de garantie / la douane : ce n'est pas un avis juridique.
 */
export const REGISTRY_PARAMS_2026: RegistryParams = Object.freeze({
  effectiveFrom: '2026-01-01',
  retentionYears: 6,
  individualCashLimitCents: null,
  consignmentInRegistry: false,
  minWeightMg: 0,
  metalsInScope: Object.freeze(['au', 'ag', 'pt', 'pd']) as RegistryParams['metalsInScope'],
}) as RegistryParams;

/** Historique des paramètres, du plus ancien au plus récent. Ajouter une version = ajouter une ligne datée. */
export const REGISTRY_PARAMS_HISTORY: readonly RegistryParams[] = Object.freeze([REGISTRY_PARAMS_2026]);

/**
 * Paramètres applicables à une date (AAAA-MM-JJ ou ISO date-heure) : la version la plus récente dont
 * `effectiveFrom` ≤ date. Avant la première version connue, on applique la première (pas de vide juridique dans l'app).
 */
export function paramsAt(date: string, history: readonly RegistryParams[] = REGISTRY_PARAMS_HISTORY): RegistryParams {
  if (history.length === 0) throw new Error('paramsAt : aucun paramètre défini');
  const day = date.slice(0, 10);
  const sorted = [...history].sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : a.effectiveFrom > b.effectiveFrom ? 1 : 0));
  let found = sorted[0]!;
  for (const p of sorted) if (p.effectiveFrom <= day) found = p;
  return found;
}

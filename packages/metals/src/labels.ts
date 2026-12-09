import type { Fineness, Metal, PreciousMetal } from './types';

/** Métaux précieux (garantie, livre de police). */
export const PRECIOUS_METALS: readonly PreciousMetal[] = ['au', 'ag', 'pt', 'pd'];

export function isPrecious(metal: Metal | undefined | null): metal is PreciousMetal {
  return metal != null && (PRECIOUS_METALS as readonly string[]).includes(metal);
}

export const METAL_LABEL: Readonly<Record<Metal, string>> = {
  au: 'Or',
  ag: 'Argent',
  pt: 'Platine',
  pd: 'Palladium',
  brass: 'Laiton',
  steel: 'Acier inoxydable',
  copper: 'Cuivre',
  other: 'Autre',
};

/** Titres usuels proposés à la saisie (‰). Vide pour les métaux non précieux. */
export const FINENESS_PRESETS: Readonly<Record<Metal, readonly Fineness[]>> = {
  au: [999, 916, 750, 585, 375],
  ag: [999, 925, 800],
  pt: [950, 900],
  pd: [950, 500],
  brass: [],
  steel: [],
  copper: [],
  other: [],
};

/** Correspondance titre de l'or → carats (titres usuels seulement). */
export const GOLD_CARATS: Readonly<Record<number, number>> = { 999: 24, 916: 22, 750: 18, 585: 14, 375: 9 };

/** Espace fine insécable (séparateur de milliers fr-FR). */
export const NNBSP = ' ';
/** Espace insécable (avant une unité : g, €, ‰). */
export const NBSP = ' ';

/** « 925 ‰ » */
export function formatFineness(fineness: Fineness): string {
  return `${fineness}${NBSP}‰`;
}

/**
 * Libellé d'un métal et de son titre : « Or 750 ‰ (18 ct) », « Argent 925 ‰ ».
 * Métal non précieux ou titre absent/nul : libellé du métal seul (« Laiton »).
 */
export function finenessLabel(metal: Metal, fineness?: Fineness | null): string {
  const label = METAL_LABEL[metal];
  if (!isPrecious(metal) || !fineness) return label;
  const carats = metal === 'au' ? GOLD_CARATS[fineness] : undefined;
  return `${label} ${formatFineness(fineness)}${carats ? ` (${carats}${NBSP}ct)` : ''}`;
}

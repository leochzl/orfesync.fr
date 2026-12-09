import { isPrecious } from '@orfesync/metals';
import { OUTSIDE, type Movement, type MovementNature } from './types';

/** Natures d'entrée en stock : départ obligatoire de OUTSIDE. */
export const FROM_OUTSIDE_NATURES: readonly MovementNature[] = [
  'purchase',
  'purchase_individual',
  'client_material_in',
  'production',
  'return',
  'melt_out',
];
/** Natures de sortie de stock : arrivée obligatoire à OUTSIDE. */
export const TO_OUTSIDE_NATURES: readonly MovementNature[] = [
  'sale',
  'consumption',
  'melt_in',
  'melt_loss',
  'client_material_out',
];
/** Natures internes : ni départ ni arrivée à OUTSIDE. */
export const INTERNAL_NATURES: readonly MovementNature[] = [
  'transfer',
  'assay_out',
  'assay_in',
];

const isNonNegativeInt = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/**
 * Contrôle un mouvement avant écriture au journal. Renvoie la liste des erreurs (en français), vide si valide.
 * Pour un contre-mouvement (`reverses`), les règles de sens sont appliquées au mouvement d'origine
 * (départ et arrivée réinversés).
 */
export function validateMovement(m: Movement): string[] {
  const errors: string[] = [];

  if (!m.id) errors.push('Identifiant manquant.');
  if (!m.at || Number.isNaN(Date.parse(m.at))) errors.push('Date du mouvement invalide.');
  if (!Number.isInteger(m.qty) || m.qty <= 0)
    errors.push('La quantité doit être un nombre entier strictement positif.');

  if (m.materialId && m.pieceId)
    errors.push('Un mouvement porte soit une matière, soit une pièce, pas les deux.');
  if (!m.materialId && !m.pieceId) errors.push('Un mouvement doit porter une matière ou une pièce.');

  if (!m.fromLocationId || !m.toLocationId) errors.push('Emplacement de départ ou d’arrivée manquant.');
  else if (m.fromLocationId === m.toLocationId)
    errors.push('Le départ et l’arrivée doivent être différents.');

  // Règles de sens, sur le mouvement d'origine pour un contre-mouvement.
  const from = m.reverses ? m.toLocationId : m.fromLocationId;
  const to = m.reverses ? m.fromLocationId : m.toLocationId;
  if (FROM_OUTSIDE_NATURES.includes(m.nature) && from !== OUTSIDE) {
    errors.push('Une entrée (achat, réception, production, retour) doit venir de « hors stock ».');
  }
  if (TO_OUTSIDE_NATURES.includes(m.nature) && to !== OUTSIDE) {
    errors.push(
      'Une sortie (vente, consommation, perte au feu, restitution) doit aller vers « hors stock ».',
    );
  }
  if (INTERNAL_NATURES.includes(m.nature) && (from === OUTSIDE || to === OUTSIDE)) {
    errors.push(
      'Un transfert, une fonte ou un envoi à la garantie reste entre deux emplacements de l’atelier.',
    );
  }
  if (m.nature === 'adjustment' && (from === OUTSIDE) === (to === OUTSIDE)) {
    errors.push('Un ajustement d’inventaire va de « hors stock » vers un emplacement, ou l’inverse.');
  }

  if (m.nature === 'production' && !m.pieceId) errors.push('Une production crée des pièces.');
  if ((m.nature === 'consumption' || m.nature === 'melt_out' || m.nature === 'melt_loss') && !m.materialId) {
    errors.push('Une consommation ou une sortie de fonte porte sur une matière.');
  }

  if (isPrecious(m.metal) && m.fineness === undefined)
    errors.push('Titre (‰) obligatoire pour un métal précieux.');
  if (m.fineness !== undefined && (!Number.isInteger(m.fineness) || m.fineness < 0 || m.fineness > 1000)) {
    errors.push('Le titre doit être un entier entre 0 et 1000 ‰.');
  }
  if (m.weightMg !== undefined && !isNonNegativeInt(m.weightMg)) {
    errors.push('Le poids doit être un nombre entier de milligrammes, positif ou nul.');
  }
  if (m.totalPriceCents !== undefined && !isNonNegativeInt(m.totalPriceCents)) {
    errors.push('Le prix doit être un nombre entier de centimes, positif ou nul.');
  }

  if (m.nature === 'purchase_individual' && !m.counterpartyId) {
    errors.push('Un achat à un particulier exige l’identité du vendeur.');
  }

  return errors;
}

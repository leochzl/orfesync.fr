import { formatGrams } from '@orfesync/metals';
import type { MovementNature } from '@orfesync/stock';
import type { LocationRecord, Material } from '@orfesync/db-local';

export const KIND_LABEL: Record<Material['kind'], string> = { metal: 'Métaux', supply: 'Fournitures', packaging: 'Emballages' };

export const FORM_LABEL: Record<NonNullable<Material['form']>, string> = {
  scrap: 'Vieux bijoux et chutes',
  ingot: 'Lingot',
  wire: 'Fil',
  sheet: 'Plaque',
  tube: 'Tube',
  chain: 'Chaîne',
  grain: 'Grenaille',
  other: 'Autre',
};

export const UNIT_LABEL: Record<Material['unit'], string> = { mg: 'grammes', piece: 'pièces', cm: 'centimètres' };

/** Libellés du journal (mots de l'atelier). */
export const MOVEMENT_LABEL: Record<MovementNature, string> = {
  purchase: 'Achat fournisseur',
  purchase_individual: 'Achat à un particulier',
  client_material_in: 'Matière cliente reçue',
  client_material_out: 'Matière cliente restituée',
  melt_in: 'Mise en fonte',
  melt_out: 'Sortie de fonte',
  melt_loss: 'Perte au feu',
  consumption: 'Consommation (fabrication)',
  production: 'Fabrication',
  transfer: 'Transfert',
  sale: 'Vente',
  return: 'Retour',
  assay_out: 'Envoi à la garantie',
  assay_in: 'Retour de la garantie',
  adjustment: 'Ajustement d’inventaire',
};

/** Quantité dans l'unité de la matière : « 12,40 g », « 25 pces », « 120 cm ». */
export function formatQty(unit: Material['unit'] | undefined, qty: number): string {
  if (unit === 'mg' || unit === undefined) return formatGrams(qty);
  if (unit === 'cm') return `${qty} cm`;
  return `${qty} pce${Math.abs(qty) > 1 ? 's' : ''}`;
}

export function locationLabel(locations: Map<string, LocationRecord>, id: string): string {
  if (id === 'outside') return 'Hors stock';
  if (id === 'workshop') return locations.get(id)?.name ?? 'Atelier';
  return locations.get(id)?.name ?? 'Emplacement inconnu';
}

/** Lien vers le document d'origine d'un mouvement. */
export function docHref(docType?: string, docId?: string): string | null {
  if (!docId) return null;
  if (docType === 'purchase') return `/achats/fiche?id=${docId}`;
  if (docType === 'melt') return `/fontes/lot?id=${docId}`;
  return null;
}

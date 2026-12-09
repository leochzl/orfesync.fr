/**
 * Contenu publié de la vitrine d'un atelier (`publication.kind = 'showcase'`, lu par apps/web sur /a/{slug}).
 * Contrat partagé app ↔ site. Contenu MINIMAL, choisi par l'atelier : jamais de prix d'achat, de stock,
 * de client ni d'adresse personnelle (docs/2_ARCHITECTURE.md §5.4).
 */
export interface ShowcasePayload {
  version: 1;
  /** Nom affiché de l'atelier (nom commercial). */
  name: string;
  tagline?: string;
  about?: string;
  city?: string;
  links?: { instagram?: string; website?: string; email?: string };
  /** Afficher les prix publics des modèles. */
  showPrices: boolean;
  /** Accepter les demandes de sur-mesure (formulaire envoyé par e-mail à l'atelier). */
  customRequests: boolean;
  collections: { name: string; models: ShowcaseModel[] }[];
  /** Points de vente actifs : boutiques en dépôt en cours, salons à venir. */
  outlets: { kind: 'shop' | 'fair'; name: string; city?: string; from?: string; to?: string }[];
  updatedAt: string;
}

export interface ShowcaseModel {
  id: string;
  name: string;
  category: string;
  description?: string;
  /** URL publique de la photo (copie publiée), ou data URL réduite (≤ 60 ko) en attendant le stockage public. */
  photo?: string;
  /** Prix public « à partir de » en centimes, si showPrices. */
  priceFromCents?: number;
  materials?: string;
}

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** Slug proposé à partir du nom de l'atelier : « Atelier des Lices » → « atelier-des-lices ». */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Contrôle minimal d'un payload reçu (côté serveur, avant publication). Renvoie la liste des erreurs. */
export function checkShowcase(p: unknown): string[] {
  const e: string[] = [];
  const o = p as Partial<ShowcasePayload> | null;
  if (!o || typeof o !== 'object') return ['Contenu illisible.'];
  if (o.version !== 1) e.push('Version inconnue.');
  if (!o.name || typeof o.name !== 'string' || o.name.length > 80) e.push('Nom manquant ou trop long.');
  if (!Array.isArray(o.collections)) e.push('Collections manquantes.');
  else if (o.collections.reduce((n, c) => n + (Array.isArray(c.models) ? c.models.length : 0), 0) > 200) e.push('Trop de modèles (200 au plus).');
  if (!Array.isArray(o.outlets)) e.push('Points de vente manquants.');
  if (JSON.stringify(o).length > 2_000_000) e.push('Contenu trop lourd (photos à réduire).');
  return e;
}

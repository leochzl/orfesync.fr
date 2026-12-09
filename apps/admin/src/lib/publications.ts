import type { Tone } from '@/components/ui/card';
import { WEB_URL } from './urls';

/** Publications d'un atelier (table `publication`, docs/2_ARCHITECTURE.md §5.4). */
export const PUBLICATION_KINDS = [
  { key: 'showcase', label: 'Vitrine', plural: 'Vitrines' },
  { key: 'consignment_portal', label: 'Portail de dépôt', plural: 'Portails de dépôt' },
  { key: 'sent_invoice', label: 'Facture envoyée', plural: 'Factures envoyées' },
] as const;
export const kindLabel = (kind: string) => PUBLICATION_KINDS.find((k) => k.key === kind)?.label ?? kind;

export type PublicationStatus = 'online' | 'expired' | 'revoked';
export const PUBLICATION_STATUS: Record<PublicationStatus, { label: string; tone: Tone }> = {
  online: { label: 'En ligne', tone: 'success' },
  expired: { label: 'Expirée', tone: 'neutral' },
  revoked: { label: 'Hors ligne', tone: 'neutral' },
};
export function publicationStatus(p: { revokedAt: Date | null; expiresAt: Date | null }, now = Date.now()): PublicationStatus {
  if (p.revokedAt) return 'revoked';
  if (p.expiresAt && p.expiresAt.getTime() < now) return 'expired';
  return 'online';
}

/** Libellé lisible : `label` = première clé usuelle du contenu publié (lue en SQL, cf. listPublications), jamais le contenu entier. */
export function publicationTitle(p: { kind: string; slug: string | null; label: string | null }): string {
  const l = p.label?.trim();
  if (p.kind === 'sent_invoice') return l ? `Facture ${l}` : 'Facture';
  if (p.kind === 'consignment_portal') return l ? `Dépôt · ${l}` : 'Dépôt';
  return l || (p.slug ? `/a/${p.slug}` : 'Vitrine');
}

/** Lien public : seulement la vitrine (les portails et factures passent par un jeton secret, jamais affiché ici). */
export const publicUrl = (p: { kind: string; slug: string | null }) => (p.kind === 'showcase' && p.slug ? `${WEB_URL}/a/${p.slug}` : null);

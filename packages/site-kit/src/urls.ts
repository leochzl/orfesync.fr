/** Adresses publiques d'un site (docs/17_SITE_BOUTIQUE.md §3). */

export interface SiteAddress {
  slug: string;
  /** Domaine principal choisi (personnalisé, actif) ; absent = sous-domaine. */
  primaryHost?: string | null;
}

/**
 * Adresse d'un site. `base` : modèle de l'adresse des sous-domaines, `{slug}` remplacé
 * (production : `https://{slug}.orfesync.fr`, dev : `http://{slug}.localhost:6303`).
 */
export function siteUrl(site: SiteAddress, base = 'https://{slug}.orfesync.fr'): string {
  if (site.primaryHost) return `https://${site.primaryHost}`;
  return base.replace('{slug}', site.slug).replace(/\/$/, '');
}

export function subdomainUrl(slug: string, base = 'https://{slug}.orfesync.fr'): string {
  return base.replace('{slug}', slug).replace(/\/$/, '');
}

/** Lien de suivi d'un colis pour les transporteurs courants (sinon null). */
export function trackingUrl(carrier: string | undefined, tracking: string | undefined): string | null {
  if (!tracking) return null;
  const t = encodeURIComponent(tracking.trim());
  const c = (carrier ?? '').toLowerCase();
  if (/colissimo|la ?poste|lettre/.test(c)) return `https://www.laposte.fr/outils/suivre-vos-envois?code=${t}`;
  if (/mondial/.test(c)) return `https://www.mondialrelay.fr/suivi-de-colis/?numeroExpedition=${t}`;
  if (/chronopost/.test(c)) return `https://www.chronopost.fr/tracking-no-cms/suivi-page?listeNumerosLT=${t}`;
  if (/ups/.test(c)) return `https://www.ups.com/track?tracknum=${t}`;
  if (/dhl/.test(c)) return `https://www.dhl.com/fr-fr/home/tracking.html?tracking-id=${t}`;
  return null;
}

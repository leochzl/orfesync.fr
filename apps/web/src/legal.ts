/**
 * Identité légale de l'éditeur — UNE seule source pour mentions légales, confidentialité, CGU,
 * JSON-LD et e-mails. Les mentions encore manquantes sont signalées « [à compléter] » (TODO avant mise en ligne).
 */
export const LEGAL = {
  company: 'SOBO Unipessoal Lda',
  form: 'société unipersonnelle à responsabilité limitée de droit portugais (Sociedade Unipessoal por Quotas)',
  /** Adresse du siège social, sur une ligne (ex. « Rua …, 1000-000 Ville »). */
  address: 'Rua do Ribeirinho, n.º 6, 2530-095 Lourinhã',
  city: 'Lourinhã',
  country: 'Portugal',
  /** Numéro d'identification de la société (NIPC). */
  nipc: '516644599',
  /** Numéro de TVA intracommunautaire (PT + NIPC), si différent. */
  vat: 'PT516644599',
  /** Capital social, ex. « 1 000 € ». Facultatif. */
  capital: '[à compléter]',
  director: 'Léo Chuzel',
  email: 'contact@orfesync.fr',
  host: { name: 'Cloudflare, Inc.', address: '101 Townsend St, San Francisco, CA 94107, États-Unis', url: 'https://www.cloudflare.com' },
  /** Date de dernière mise à jour des documents juridiques (AAAA-MM-JJ). */
  updated: '2026-12-09',
  /** Médiateur de la consommation (CGV) : à désigner avant la mise en ligne. */
  mediator: '[à compléter]',
  /** Immatriculation (Conservatória do Registo Comercial). */
  registry: '[à compléter]',
} as const;

export const legalAddress = () => [LEGAL.address, LEGAL.address ? '' : LEGAL.city, LEGAL.country].filter(Boolean).join(', ');

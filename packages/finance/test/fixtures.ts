import type { Invoice, PosSale, Workshop } from '../src';

/** Atelier fictif (jamais de données réelles). */
export const atelierMicro: Workshop = {
  statut: 'micro',
  vatRegime: 'franchise',
  raisonSociale: 'Atelier Lune Rousse',
  siret: '12345678900012',
  address: '3 rue des Orfèvres, 13001 Marseille',
};

export const atelierAssujetti: Workshop = {
  statut: 'societe',
  vatRegime: 'assujetti',
  raisonSociale: 'Lune Rousse SARL',
  siret: '98765432100019',
  tvaIntra: 'FR12987654321',
};

/** Facture mixte : une bague (vente) + mise à taille et gravure (prestations). 240 € au total. */
export const factureMixte: Invoice = {
  id: 'inv-1',
  kind: 'invoice',
  series: 'A',
  number: 'F-A-2026-0001',
  issuedAt: '2026-01-15',
  dueAt: '2026-01-31',
  clientName: 'Mme Martin',
  lines: [
    { label: 'Bague « Triple lien » argent 925', nature: 'sale', qty: 1, unitPriceCents: 18_000, weightMg: 4_200, fineness: 925 },
    { label: 'Mise à taille', nature: 'service', qty: 1, unitPriceCents: 3_500 },
    { label: 'Gravure (par mot)', nature: 'service', qty: 2, unitPriceCents: 1_250 },
  ],
  payments: [{ at: '2026-02-10', amountCents: 12_000, method: 'transfer' }],
  status: 'issued',
};

/** Réparation seule, payée comptant. */
export const factureReparation: Invoice = {
  id: 'inv-2',
  kind: 'invoice',
  series: 'A',
  number: 'F-A-2026-0002',
  issuedAt: '2026-01-20',
  dueAt: '2026-01-20',
  clientName: 'M. Durand',
  lines: [{ label: 'Ressoudure chaîne or 750', nature: 'service', qty: 1, unitPriceCents: 8_000 }],
  payments: [{ at: '2026-01-20', amountCents: 8_000, method: 'card' }],
  status: 'paid',
};

/** Avoir : mise à taille annulée et remboursée. */
export const avoirMiseATaille: Invoice = {
  id: 'cn-1',
  kind: 'credit_note',
  series: 'A',
  number: 'AV-A-2026-0001',
  issuedAt: '2026-03-05',
  clientName: 'Mme Martin',
  lines: [{ label: 'Mise à taille (annulée)', nature: 'service', qty: 1, unitPriceCents: 3_500 }],
  payments: [{ at: '2026-03-05', amountCents: 3_500, method: 'transfer' }],
  status: 'issued',
  creditFor: 'F-A-2026-0001',
};

export const ticketSalon: PosSale = {
  id: 'pos-1',
  ref: 'T-0001',
  at: '2026-02-14T15:32:00Z',
  lines: [{ label: 'Boucles « Goutte »', nature: 'sale', qty: 2, priceCents: 4_500 }],
  method: 'card',
};

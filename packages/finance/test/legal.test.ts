import { describe, expect, it } from 'vitest';
import { LEGAL_PARAMS, NBSP, formatSiret, legalMentions, missingLegalInfo } from '../src';
import type { Invoice } from '../src';
import { atelierAssujetti, atelierMicro, avoirMiseATaille, factureMixte } from './fixtures';

const factureOctobre: Invoice = { ...factureMixte, issuedAt: '2026-10-01', dueAt: '2026-10-31' };

describe('mentions légales générées', () => {
  it('micro-entreprise en franchise, client particulier', () => {
    expect(legalMentions(atelierMicro, factureMixte, { b2b: false })).toEqual([
      'Atelier Lune Rousse EI',
      '3 rue des Orfèvres, 13001 Marseille',
      'SIRET : 123 456 789 00012',
      'TVA non applicable, art. 293 B du CGI',
      "Date d'échéance : 31/01/2026",
    ]);
  });

  it('client professionnel : pénalités, indemnité de 40 €, escompte, catégorie de l\'opération', () => {
    expect(legalMentions(atelierMicro, factureOctobre, { b2b: true })).toEqual([
      'Atelier Lune Rousse EI',
      '3 rue des Orfèvres, 13001 Marseille',
      'SIRET : 123 456 789 00012',
      'TVA non applicable, art. 293 B du CGI',
      "Date d'échéance : 31/10/2026",
      'Pénalités de retard : taux directeur de la BCE majoré de 10 points',
      `Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : 40,00${NBSP}€`,
      "Pas d'escompte pour paiement anticipé",
      "Catégorie de l'opération : mixte (livraison de biens et prestation de services)",
    ]);
  });

  it('reprend le taux de pénalités choisi', () => {
    const m = legalMentions(atelierMicro, factureOctobre, { b2b: true, latePenaltyRatePct: 12.15 });
    expect(m).toContain(`Pénalités de retard : 12,15${NBSP}% par an`);
  });

  it('n\'ajoute la catégorie de l\'opération qu\'à partir de la date paramétrée', () => {
    const avant = legalMentions(atelierMicro, factureMixte, { b2b: true });
    expect(avant.some((m) => m.startsWith('Catégorie'))).toBe(false);
    const { issuedAt: _x, ...brouillon } = factureMixte;
    const apercu = legalMentions(atelierMicro, { ...brouillon, lines: [factureMixte.lines[1]!] }, { b2b: true });
    expect(apercu).toContain("Catégorie de l'opération : prestation de services");
    const ventes = legalMentions(atelierMicro, { ...brouillon, lines: [factureMixte.lines[0]!] }, { b2b: true, at: '2026-12-01' });
    expect(ventes).toContain("Catégorie de l'opération : livraison de biens");
    expect(LEGAL_PARAMS.operationCategory.appliesFrom).toBe('2026-09-01');
  });

  it('société assujettie : pas de « EI », numéro de TVA, pas de mention de franchise', () => {
    const m = legalMentions(atelierAssujetti, factureMixte, { b2b: false });
    expect(m[0]).toBe('Lune Rousse SARL');
    expect(m).toContain('N° de TVA intracommunautaire : FR12987654321');
    expect(m).not.toContain('TVA non applicable, art. 293 B du CGI');
  });

  it('ne double pas la mention EI déjà présente', () => {
    const m = legalMentions({ ...atelierMicro, raisonSociale: 'Lune Rousse (entrepreneur individuel)', statut: 'ei' }, factureMixte, { b2b: false });
    expect(m[0]).toBe('Lune Rousse (entrepreneur individuel)');
  });

  it('avoir et facture d\'acompte', () => {
    const av = legalMentions(atelierMicro, avoirMiseATaille, { b2b: true });
    expect(av).toContain('Avoir se rapportant à la facture n° F-A-2026-0001');
    expect(av.some((m) => m.startsWith('Pénalités'))).toBe(false);
    const ac = legalMentions(atelierMicro, { ...factureMixte, kind: 'deposit' }, { b2b: false });
    expect(ac).toContain("Facture d'acompte");
    const devis = legalMentions(atelierMicro, { ...factureOctobre, kind: 'quote' }, { b2b: true });
    expect(devis.some((m) => m.startsWith('Catégorie') || m.startsWith("Date d'échéance"))).toBe(false);
  });

  it('formate le SIRET et laisse tel quel un identifiant inattendu', () => {
    expect(formatSiret('123 45678900012')).toBe('123 456 789 00012');
    expect(formatSiret(' ABC ')).toBe('ABC');
  });

  it('liste les informations manquantes', () => {
    const { siret: _s, address: _a, ...incomplet } = atelierMicro;
    const { dueAt: _d, ...sansEcheance } = factureMixte;
    expect(missingLegalInfo(incomplet, sansEcheance, { b2b: true })).toEqual([
      "SIRET de l'atelier non renseigné.",
      "Adresse de l'atelier non renseignée.",
      "Date d'échéance non renseignée (client professionnel).",
    ]);
    const { tvaIntra: _t, ...sansTva } = atelierAssujetti;
    const { creditFor: _c, ...avoirOrphelin } = avoirMiseATaille;
    expect(missingLegalInfo({ ...sansTva, address: 'x' }, avoirOrphelin, { b2b: true })).toEqual([
      'Numéro de TVA intracommunautaire non renseigné.',
      "Avoir sans référence à la facture d'origine.",
    ]);
    expect(missingLegalInfo(atelierMicro, factureMixte, { b2b: false })).toEqual([]);
  });
});

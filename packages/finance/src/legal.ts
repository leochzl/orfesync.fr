import { formatEuros, formatPct } from './format';
import { LEGAL_PARAMS } from './params';
import type { Invoice, IsoDate, Workshop } from './types';
import { day, formatDateFr } from './util';

export const LEGAL_DISCLAIMER =
  'Mentions générées à partir de règles paramétrées connues au 2026-01 — à faire valider par l\'experte-comptable.';

export interface LegalOptions {
  /** Client professionnel (boutique) : mentions de pénalités, indemnité forfaitaire, escompte. */
  b2b: boolean;
  /** Taux annuel des pénalités de retard (%). À défaut, mention du taux légal supplétif (paramètre). */
  latePenaltyRatePct?: number;
  /** Date de référence si le document n'est pas encore émis (aperçu). */
  at?: IsoDate;
}

/** « 12345678900012 » → « 123 456 789 00012 ». */
export function formatSiret(siret: string): string {
  const d = siret.replace(/\s+/g, '');
  return /^\d{14}$/.test(d) ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}` : siret.trim();
}

function displayName(w: Workshop): string {
  const name = w.raisonSociale.trim();
  if (w.statut === 'societe') return name;
  if (/\bEI\b|entrepreneur individuel/i.test(name)) return name;
  return `${name} ${LEGAL_PARAMS.individualEntrepreneur.suffix}`;
}

function operationCategory(inv: Pick<Invoice, 'lines'>): string {
  const hasSale = inv.lines.some((l) => l.nature === 'sale');
  const hasService = inv.lines.some((l) => l.nature === 'service');
  if (hasSale && hasService) return 'mixte (livraison de biens et prestation de services)';
  return hasService ? 'prestation de services' : 'livraison de biens';
}

/**
 * Mentions à imprimer sur un document, générées à partir de `LEGAL_PARAMS` (règles datées, à valider).
 * N'invente aucune mention : seules les règles paramétrées sont produites.
 */
export function legalMentions(workshop: Workshop, inv: Invoice, opts: LegalOptions): string[] {
  const out: string[] = [displayName(workshop)];
  if (workshop.address) out.push(workshop.address.trim());
  if (workshop.siret) out.push(`SIRET : ${formatSiret(workshop.siret)}`);
  if (workshop.vatRegime === 'assujetti' && workshop.tvaIntra) out.push(`N° de TVA intracommunautaire : ${workshop.tvaIntra.trim()}`);
  if (workshop.vatRegime === 'franchise') out.push(LEGAL_PARAMS.franchiseVat.text);

  if (inv.kind === 'credit_note' && inv.creditFor) out.push(`Avoir se rapportant à la facture n° ${inv.creditFor}`);
  if (inv.kind === 'deposit') out.push("Facture d'acompte");

  const billing = inv.kind === 'invoice' || inv.kind === 'deposit';
  if (billing && inv.dueAt) out.push(`Date d'échéance : ${formatDateFr(inv.dueAt)}`);

  if (opts.b2b && billing) {
    out.push(
      opts.latePenaltyRatePct !== undefined
        ? `Pénalités de retard : ${formatPct(opts.latePenaltyRatePct)} par an`
        : `Pénalités de retard : ${LEGAL_PARAMS.latePenalty.defaultText}`,
    );
    out.push(
      `Indemnité forfaitaire pour frais de recouvrement en cas de retard de paiement : ${formatEuros(LEGAL_PARAMS.recoveryIndemnity.amountCents)}`,
    );
    out.push(LEGAL_PARAMS.noDiscount.text);
  }

  const ref = inv.issuedAt ?? opts.at;
  if (opts.b2b && inv.kind !== 'quote' && (!ref || day(ref) >= LEGAL_PARAMS.operationCategory.appliesFrom)) {
    out.push(`Catégorie de l'opération : ${operationCategory(inv)}`);
  }
  return out;
}

/** Informations manquantes pour produire les mentions (à afficher à l'utilisatrice, pas sur la facture). */
export function missingLegalInfo(workshop: Workshop, inv: Invoice, opts: LegalOptions): string[] {
  const out: string[] = [];
  if (!workshop.siret) out.push('SIRET de l\'atelier non renseigné.');
  if (!workshop.address) out.push('Adresse de l\'atelier non renseignée.');
  if (workshop.vatRegime === 'assujetti' && !workshop.tvaIntra && opts.b2b) out.push('Numéro de TVA intracommunautaire non renseigné.');
  if (inv.kind === 'credit_note' && !inv.creditFor) out.push('Avoir sans référence à la facture d\'origine.');
  if (opts.b2b && (inv.kind === 'invoice' || inv.kind === 'deposit') && !inv.dueAt) out.push('Date d\'échéance non renseignée (client professionnel).');
  return out;
}

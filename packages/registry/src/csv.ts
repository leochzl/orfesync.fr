import type { Metal } from '@orfesync/metals';
import type { MovementNature, PaymentMethod } from '@orfesync/stock';
import { entryNumber, mergeSeries } from './registry';
import type { CounterpartySnapshot, RegistryEntry } from './types';

export const NATURE_LABELS: Record<MovementNature, string> = {
  purchase: 'Achat',
  purchase_individual: 'Achat à un particulier',
  client_material_in: 'Réception matière cliente',
  client_material_out: 'Restitution matière cliente',
  melt_in: 'Fonte (entrée)',
  melt_out: 'Fonte (sortie)',
  melt_loss: 'Perte au feu',
  consumption: 'Consommation',
  production: 'Fabrication',
  transfer: 'Dépôt-vente',
  sale: 'Vente',
  return: 'Retour client',
  assay_out: 'Envoi à la garantie',
  assay_in: 'Retour de la garantie',
  adjustment: "Ajustement d'inventaire",
};

export const METAL_LABELS: Record<Metal, string> = {
  au: 'Or',
  ag: 'Argent',
  pt: 'Platine',
  pd: 'Palladium',
  brass: 'Laiton',
  steel: 'Acier',
  copper: 'Cuivre',
  other: 'Autre',
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  card: 'Carte',
  transfer: 'Virement',
  cheque: 'Chèque',
  other: 'Autre',
};

export const CSV_HEADERS = [
  'N°',
  'Date',
  'Sens',
  'Nature',
  'Désignation',
  'Métal',
  'Titre (‰)',
  'Poids (g)',
  'Contrepartie',
  'Adresse',
  "Pièce d'identité",
  'Prix (€)',
  'Paiement',
  'Document',
  'Empreinte',
] as const;

/** Entier (en centièmes) → « 12,05 » ; arrondi à l'entier le plus proche avant formatage. */
function decimal2(hundredths: number): string {
  const n = Math.round(hundredths);
  const abs = Math.abs(n);
  return `${n < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/** Poids en grammes, 2 décimales (docs/6 §2.2), virgule décimale. 1 234 mg → « 1,23 ». */
export const formatGrams = (mg: number): string => decimal2(mg / 10);
/** Montant en euros, 2 décimales, virgule décimale. 1 250 c → « 12,50 ». */
export const formatEuros = (cents: number): string => decimal2(cents);

const pad = (n: string | number): string => String(n).padStart(2, '0');

/**
 * Date-heure « JJ/MM/AAAA HH:mm ». Une date ISO avec fuseau (Z ou ±hh:mm) est convertie dans `timeZone`
 * (Europe/Paris par défaut) ; une date sans fuseau est prise telle qu'écrite (heure locale de l'atelier).
 */
export function formatDateTimeFr(at: string, timeZone = 'Europe/Paris'): string {
  if (/T.*(Z|[+-]\d{2}:?\d{2})$/i.test(at)) {
    const d = new Date(at);
    if (!Number.isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('fr-FR', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(d);
      const get = (t: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === t)?.value ?? '';
      return `${get('day')}/${get('month')}/${get('year')} ${pad(get('hour'))}:${get('minute')}`;
    }
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(at);
  if (!m) return at;
  return `${m[3]}/${m[2]}/${m[1]} ${m[4] ?? '00'}:${m[5] ?? '00'}`;
}

/** Échappement CSV + neutralisation des formules (=, +, -, @ en tête) pour les champs texte libres. */
function cell(value: string, freeText = false): string {
  let v = value;
  if (freeText && /^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return /[;"\r\n]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function idDocumentText(cp: CounterpartySnapshot): string {
  const d = cp.idDocument;
  if (!d) return '';
  const extra = [d.issuedBy, d.issuedAt].filter(Boolean).join(', ');
  return `${d.type} n° ${d.number}${extra ? ` (${extra})` : ''}`;
}

/**
 * Export CSV du livre de police (toutes séries fusionnées, `mergeSeries`) : UTF-8 avec BOM, séparateur `;`,
 * fins de ligne CRLF, décimales à virgule, dates JJ/MM/AAAA HH:mm.
 * Colonnes = `CSV_HEADERS`. Les poinçons sont ajoutés à la désignation (« poinçons : … ») et une contre-écriture
 * est signalée en tête de désignation (« [Annule A-3] »), pour rester dans les colonnes demandées.
 */
export function toCsv(entries: RegistryEntry[], opts: { timeZone?: string } = {}): string {
  const numberById = new Map(entries.map((e) => [e.id, entryNumber(e)]));
  const lines = [CSV_HEADERS.map((h) => cell(h)).join(';')];
  for (const e of mergeSeries(entries)) {
    let designation = e.designation;
    if (e.hallmarks) designation += ` (poinçons : ${e.hallmarks})`;
    if (e.reverses) designation = `[Annule ${numberById.get(e.reverses) ?? e.reverses}] ${designation}`;
    lines.push(
      [
        cell(entryNumber(e)),
        cell(formatDateTimeFr(e.at, opts.timeZone)),
        cell(e.direction === 'in' ? 'Entrée' : 'Sortie'),
        cell(NATURE_LABELS[e.nature]),
        cell(designation, true),
        cell(METAL_LABELS[e.metal]),
        cell(String(e.fineness)),
        cell(formatGrams(e.weightMg)),
        cell(e.counterparty.name, true),
        cell(e.counterparty.address ?? '', true),
        cell(idDocumentText(e.counterparty), true),
        cell(e.priceCents === undefined ? '' : formatEuros(e.priceCents)),
        cell(e.payment ? PAYMENT_LABELS[e.payment] : ''),
        cell(e.docRef ?? '', true),
        cell(e.hash),
      ].join(';'),
    );
  }
  return `﻿${lines.join('\r\n')}\r\n`;
}

import { PAYMENT_METHOD_LABELS } from './books';
import { formatDecimalComma } from './format';
import type { PaymentMethod } from './types';
import { formatDateFr } from './util';

export type CsvCell = string | number | boolean | null | undefined;
export type CsvRow = Record<string, CsvCell>;

export interface CsvColumn {
  key: string;
  header: string;
  /** text (défaut) ; cents → « 12,34 » ; date → « JJ/MM/AAAA » ; method → libellé du mode de paiement. */
  type?: 'text' | 'cents' | 'date' | 'method';
}

const BOM = '﻿';

function escapeCell(v: string): string {
  return /[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

function renderCell(value: CsvCell, type: CsvColumn['type']): string {
  if (value === null || value === undefined) return '';
  if (type === 'cents' && typeof value === 'number') return formatDecimalComma(value);
  if (type === 'date' && typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return formatDateFr(value);
  if (type === 'method' && typeof value === 'string' && value in PAYMENT_METHOD_LABELS) {
    return PAYMENT_METHOD_LABELS[value as PaymentMethod];
  }
  if (typeof value === 'number') return String(value).replace('.', ',');
  return String(value);
}

/** Colonnes déduites de la première ligne : les clés finissant par « Cents » sont des montants. */
export function inferColumns(rows: readonly CsvRow[]): CsvColumn[] {
  const first = rows[0];
  if (!first) return [];
  return Object.keys(first).map((key) =>
    key.endsWith('Cents') ? { key, header: key.slice(0, -5), type: 'cents' as const } : { key, header: key },
  );
}

/**
 * Export tableur / experte-comptable : BOM UTF-8, séparateur « ; », décimales à virgule, fins de ligne CRLF.
 */
export function toAccountingCsv(rows: readonly CsvRow[], columns: readonly CsvColumn[] = inferColumns(rows)): string {
  const lines = [columns.map((c) => escapeCell(c.header)).join(';')];
  for (const row of rows) lines.push(columns.map((c) => escapeCell(renderCell(row[c.key], c.type))).join(';'));
  return BOM + lines.join('\r\n') + '\r\n';
}

export const RECETTES_CSV_COLUMNS: readonly CsvColumn[] = [
  { key: 'date', header: 'Date', type: 'date' },
  { key: 'ref', header: 'Référence' },
  { key: 'client', header: 'Client' },
  { key: 'nature', header: 'Nature' },
  { key: 'saleCents', header: 'Ventes', type: 'cents' },
  { key: 'serviceCents', header: 'Prestations', type: 'cents' },
  { key: 'amountCents', header: 'Montant', type: 'cents' },
  { key: 'method', header: 'Mode de paiement', type: 'method' },
];

export const PURCHASES_CSV_COLUMNS: readonly CsvColumn[] = [
  { key: 'date', header: 'Date', type: 'date' },
  { key: 'supplier', header: 'Fournisseur' },
  { key: 'label', header: 'Libellé' },
  { key: 'amountCents', header: 'Montant', type: 'cents' },
  { key: 'method', header: 'Mode de paiement', type: 'method' },
  { key: 'docRef', header: 'Justificatif' },
];

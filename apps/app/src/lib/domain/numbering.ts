import { formatNumber } from '@orfesync/finance';
import type { LocalStore, TableName } from '@orfesync/db-local';
import { deviceLetter } from './registry';

/**
 * Numéros de documents par série d'appareil (docs/2_ARCHITECTURE.md §5.2) : « ACH-A-2026-0007 ».
 * Le prochain numéro = 1 + le plus grand déjà présent dans la table pour ce préfixe, cette série et cette année
 * (robuste après une restauration ou un effacement de l'appareil).
 */
export type DocPrefix = 'ACH' | 'FON' | 'LOT' | 'DEP' | 'CMD' | 'TIC' | 'SAL' | 'CER' | 'ENV';
const TABLE: Record<DocPrefix, TableName> = {
  ACH: 'purchases',
  FON: 'meltBatches',
  LOT: 'productionBatches',
  DEP: 'consignments',
  CMD: 'orders',
  TIC: 'posSales',
  SAL: 'fairs',
  CER: 'certificates',
  ENV: 'assayShipments',
};

function maxSeq(numbers: (string | undefined)[], head: string): number {
  let max = 0;
  for (const n of numbers) if (n?.startsWith(head)) max = Math.max(max, Number(n.slice(head.length)) || 0);
  return max;
}

export function nextDocNumber(store: LocalStore, prefix: DocPrefix, at = new Date()): string {
  const head = `${prefix}-${deviceLetter(store)}-${at.getFullYear()}-`;
  const rows = store.all(TABLE[prefix]) as { number?: string }[];
  return `${head}${String(maxSeq(rows.map((r) => r.number), head) + 1).padStart(4, '0')}`;
}

/** Factures, avoirs, devis, acomptes : format de `@orfesync/finance` (F-A-2026-0001). Attribué à l'émission. */
export function nextInvoiceNumber(store: LocalStore, kind: 'invoice' | 'credit_note' | 'quote' | 'deposit', at = new Date()): { number: string; series: string } {
  const series = deviceLetter(store);
  const year = at.getFullYear();
  const head = formatNumber(kind, series, year, 1).replace(/0*1$/, '');
  const seq = maxSeq(store.all('invoices').map((i) => i.number), head) + 1;
  return { number: formatNumber(kind, series, year, seq), series };
}

/** Référence de pièce lisible : préfixe du modèle + année + compteur (« LIC-26-0137 »). Une référence d'une pièce supprimée n'est jamais réattribuée (livre de police, étiquettes déjà imprimées). */
export function nextPieceRef(store: LocalStore, prefix: string, at = new Date()): string {
  const p = (prefix || 'P').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'P';
  const head = `${p}-${String(at.getFullYear()).slice(2)}${deviceLetter(store)}-`;
  return `${head}${String(maxSeq(store.allWithDeleted('pieces').map((x) => x.ref), head) + 1).padStart(4, '0')}`;
}

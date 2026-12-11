/**
 * Lecture locale des sources d'import (CSV, Excel, Numbers exporté, OpenDocument, collage).
 * Rien ne quitte le navigateur : ces fonctions ne font aucun appel réseau.
 */
import Papa from 'papaparse';
import { isBlank } from './normalize';

export type ImportSource = 'csv' | 'xlsx' | 'paste';
import type { EshopPlatform } from './types';
export type Cell = string | number | boolean | Date;

export interface RawTable {
  /** Nom lisible (feuille Excel, nom de fichier). */
  name: string;
  headers: string[];
  rows: Cell[][];
  source: ImportSource;
  /** Catalogue lu sur une boutique en ligne (ou fichier qui en vient). */
  platform?: EshopPlatform;
}

// ------------------------------------------------------------------ décodage
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes); // Excel « CSV (séparateur : point-virgule) » sous Windows
  }
}

// ------------------------------------------------------------------ tableaux bruts → RawTable
/** Trouve la ligne d'en-tête (première ligne avec ≥ 2 cellules remplies parmi les 10 premières) et nettoie. */
export function toTable(name: string, grid: Cell[][], source: ImportSource): RawTable | null {
  const rows = grid.filter((r) => r.some((c) => !isBlank(c)));
  if (!rows.length) return null;
  const minFilled = Math.min(2, Math.max(...rows.slice(0, 10).map((r) => r.filter((c) => !isBlank(c)).length)));
  const hi = rows.findIndex((r) => r.filter((c) => !isBlank(c)).length >= minFilled);
  const rawHeaders = rows[hi]!.map((h) => String(h ?? '').replace(/\s+/g, ' ').trim());
  const width = Math.max(rawHeaders.length, ...rows.slice(hi + 1).map((r) => r.length));
  const seen = new Map<string, number>();
  const headers = Array.from({ length: width }, (_, i) => {
    const h = rawHeaders[i] || `Colonne ${i + 1}`;
    const n = (seen.get(h) ?? 0) + 1;
    seen.set(h, n);
    return n > 1 ? `${h} (${n})` : h;
  });
  // Colonnes entièrement vides et sans en-tête : supprimées
  const keep = headers.map((h, i) => !/^Colonne \d+$/.test(h) || rows.slice(hi + 1).some((r) => !isBlank(r[i])));
  const body = rows.slice(hi + 1).map((r) => headers.map((_, i) => normalizeCell(r[i])).filter((_, i) => keep[i]));
  return { name, headers: headers.filter((_, i) => keep[i]), rows: body, source };
}

const normalizeCell = (c: unknown): Cell => (c === null || c === undefined ? '' : typeof c === 'string' ? c.trim() : (c as Cell));

// ------------------------------------------------------------------ CSV
export function readCsv(text: string, name = 'Fichier CSV', source: ImportSource = 'csv'): RawTable | null {
  const res = Papa.parse<string[]>(text.trim(), { delimiter: '', delimitersToGuess: [';', ',', '\t', '|'], skipEmptyLines: 'greedy' });
  return toTable(name, res.data, source);
}

// ------------------------------------------------------------------ Excel / ODS
/** SheetJS (~1 Mo) est chargé à la demande, seulement quand un classeur est lu. */
export async function readWorkbook(bytes: Uint8Array, fileName = 'Classeur'): Promise<RawTable[]> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(bytes, { type: 'array', cellDates: true, dense: true });
  const out: RawTable[] = [];
  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const grid = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: '', blankrows: false });
    const t = toTable(wb.SheetNames.length > 1 ? sheetName : fileName.replace(/\.[^.]+$/, ''), grid, 'xlsx');
    if (t && t.rows.length) out.push(t);
  }
  return out;
}

// ------------------------------------------------------------------ Collage
/** Contenu du presse-papier : HTML (<table> d'Excel / Google Sheets) prioritaire, sinon texte tabulé. */
export function readPaste(text: string, html?: string): RawTable | null {
  if (html && /<table/i.test(html) && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const grid = [...doc.querySelectorAll('table tr')].map((tr) => [...tr.querySelectorAll('th,td')].map((td) => (td.textContent ?? '').replace(/\s+/g, ' ').trim()));
    const t = toTable('Tableau collé', grid, 'paste');
    if (t && t.rows.length) return t;
  }
  if (!text.trim()) return null;
  const delimiter = text.includes('\t') ? '\t' : text.includes(';') ? ';' : text.includes(',') ? ',' : '\t';
  const res = Papa.parse<string[]>(text.replace(/\r\n?/g, '\n').trim(), { delimiter, skipEmptyLines: 'greedy' });
  return toTable('Tableau collé', res.data, 'paste');
}

/** Le texte du presse-papier ressemble-t-il à un tableau (≥ 2 lignes et ≥ 2 colonnes) ? */
export const looksTabular = (text: string, html?: string) =>
  (!!html && /<table/i.test(html) && /<tr[\s>][\s\S]*<tr[\s>]/i.test(html)) || text.trim().split('\n').filter((l) => l.includes('\t')).length >= 2;

// ------------------------------------------------------------------ Aiguillage par fichier
export async function readFile(file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }): Promise<RawTable[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'numbers') throw new Error('Fichier Numbers : dans Numbers, faites Fichier → Exporter vers → Excel, puis importez le fichier .xlsx.');
  if (['xlsx', 'xlsm', 'xls', 'ods'].includes(ext)) {
    const t = await readWorkbook(bytes, file.name);
    if (!t.length) throw new Error('Ce classeur ne contient aucune ligne.');
    return t;
  }
  if (['csv', 'tsv', 'txt'].includes(ext)) {
    const t = readCsv(decodeText(bytes), file.name.replace(/\.[^.]+$/, ''));
    if (!t || !t.rows.length) throw new Error('Ce fichier ne contient aucune ligne.');
    return [t];
  }
  throw new Error(`Format non pris en charge (.${ext}). Formats acceptés : Excel (.xlsx, .xls), CSV, OpenDocument (.ods).`);
}

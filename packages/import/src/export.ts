/** Export en formats ouverts : CSV (Excel FR) et XLSX. Tout est généré dans le navigateur. */
import { ENTITIES, getPath } from './entities';
import type { AnyRecord, ExportContext, FieldSpec, ImportTable } from './types';

export type ExportCell = string | number;

const frDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
const pad = (n: number) => String(n).padStart(2, '0');

export const exportFields = (entity: ImportTable): FieldSpec[] => ENTITIES[entity].fields.filter((f) => !f.importOnly);
/** Colonnes du modèle de fichier à remplir (import). */
export const templateFields = (entity: ImportTable): FieldSpec[] => ENTITIES[entity].fields.filter((f) => !f.exportOnly && !(f.importOnly && f.key === '_fullName'));

export function formatValue(field: FieldSpec, value: unknown): ExportCell {
  if (value === undefined || value === null || value === '') return '';
  switch (field.type) {
    case 'date': return frDate(String(value));
    case 'money': return Number(value) / 100;
    case 'weight': return Number(value) / 1000;
    case 'int': case 'number': case 'fineness': return Number(value);
    case 'bool': return value ? 'Oui' : 'Non';
    case 'enum': return field.options?.find((o) => o.value === String(value))?.label ?? String(value);
    case 'list': return Array.isArray(value) ? value.join(', ') : String(value);
    default: return String(value);
  }
}

/** Tableau (en-têtes + lignes) d'une entité, prêt pour CSV ou Excel. */
export function toGrid(entity: ImportTable, records: AnyRecord[], ctx: ExportContext): { headers: string[]; rows: ExportCell[][] } {
  const spec = ENTITIES[entity];
  const fields = exportFields(entity);
  const rows = records.map((r) =>
    fields.map((f) => {
      if (!f.key.startsWith('_')) return formatValue(f, getPath(r, f.key));
      const v = spec.exportValue?.(r, f.key, ctx);
      // Valeur calculée : montants en centimes, le reste tel quel
      return v === undefined || v === null ? '' : f.type === 'money' ? formatValue(f, v) : (v as ExportCell);
    }),
  );
  return { headers: fields.map((f) => f.label), rows };
}

/** CSV lisible par Excel en français : UTF-8 avec BOM, séparateur « ; », décimales à virgule. */
export function toCsv(grid: { headers: string[]; rows: ExportCell[][] }): string {
  const cell = (v: ExportCell) => {
    const s = typeof v === 'number' ? String(v).replace('.', ',') : v;
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [grid.headers, ...grid.rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

export async function toXlsx(sheets: { name: string; headers: string[]; rows: ExportCell[][] }[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.headers, ...s.rows]);
    ws['!cols'] = s.headers.map((h, i) => ({ wch: Math.min(48, Math.max(h.length + 2, ...s.rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31));
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

/** Modèle à remplir : en-têtes reconnus + une ligne d'exemple (atelier fictif). */
export function templateGrid(entity: ImportTable): { headers: string[]; rows: ExportCell[][] } {
  const fields = templateFields(entity);
  return { headers: fields.map((f) => f.label), rows: [fields.map((f) => f.example ?? '')] };
}

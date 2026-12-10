'use client';
import { ENTITIES, templateGrid, toCsv, toGrid, toXlsx, type AnyRecord, type ExportCell, type ImportTable } from '@orfesync/import';
import { db } from '@/lib/data';
import { exportContext, exportRecords } from '@/lib/domain/import';
import { downloadBlob, downloadText } from '@/lib/download';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const slug = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const today = () => new Date().toLocaleDateString('sv-SE'); // AAAA-MM-JJ, heure locale

export async function downloadGrid(name: string, sheet: string, grid: { headers: string[]; rows: ExportCell[][] }, format: 'xlsx' | 'csv') {
  if (format === 'csv') return downloadText(`${name}.csv`, toCsv(grid));
  const bytes = await toXlsx([{ name: sheet, ...grid }]);
  downloadBlob(`${name}.xlsx`, new Blob([bytes as BlobPart], { type: XLSX_MIME }));
}

/** Exporte une liste (toute la liste, ou les enregistrements affichés). Renvoie le nombre de lignes. */
export async function exportEntity(entity: ImportTable, format: 'xlsx' | 'csv', records?: AnyRecord[]): Promise<number> {
  const store = db();
  const rows = records ?? exportRecords(store, entity);
  if (!rows.length) return 0;
  const spec = ENTITIES[entity];
  await downloadGrid(`orfesync-${slug(spec.plural)}-${today()}`, spec.plural, toGrid(entity, rows, exportContext(store)), format);
  return rows.length;
}

/** Modèle Excel à remplir : colonnes reconnues + une ligne d'exemple. */
export const downloadTemplate = (entity: ImportTable) => downloadGrid(`modele-import-${slug(ENTITIES[entity].plural)}`, ENTITIES[entity].plural, templateGrid(entity), 'xlsx');

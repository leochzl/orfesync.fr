/** Transformation des lignes brutes en enregistrements validés, prêts à écrire. */
import { ENTITIES, setPath } from './entities';
import { matchOption, mergeOptions } from './match';
import { isBlank, norm, parseBool, parseDate, parseEmail, parseFineness, parseList, parseMoney, parseNumber, parsePhone, parseWeightMg } from './normalize';
import type { RawTable } from './read';
import { detectEshop } from './eshop';
import type { ColumnMapping } from './mapping';
import type { BuildContext, EnumOption, FieldSpec, ImportTable, Values } from './types';

export interface PreparedRow {
  /** Index de la ligne dans la source (0 = première ligne de données). */
  index: number;
  record: Record<string, unknown> & { id: string };
  /** Données d'écriture hors enregistrement (stock de départ, modèle…). */
  meta: Record<string, unknown>;
  errors: string[];
  warnings: string[];
  /** Champs en erreur (pour surligner les cellules). */
  badFields: string[];
  dedupeKey?: string;
  /** Doublon d'un enregistrement existant (id) ou d'une ligne précédente du fichier ('file'). */
  duplicateOf?: string;
}

export interface PreparedTable {
  entity: ImportTable;
  rows: PreparedRow[];
  /** Champs effectivement alimentés (colonnes de l'aperçu). */
  fields: FieldSpec[];
}

export { matchOption } from './match';

// ------------------------------------------------------------------ conversion d'une cellule
type Parsed = { ok: true; value: unknown } | { ok: false; message: string };

function parseCell(field: FieldSpec, raw: unknown): Parsed {
  if (raw === undefined || raw === null || (typeof raw === 'string' && isBlank(raw) && field.type !== 'bool')) return { ok: true, value: undefined };
  const bad = (what: string): Parsed => ({ ok: false, message: `${field.label} : ${what} « ${String(raw).slice(0, 40)} »` });
  const check = (v: unknown, what: string): Parsed => (v === null ? bad(what) : { ok: true, value: v });
  switch (field.type) {
    case 'text': return { ok: true, value: String(raw instanceof Date ? raw.toISOString().slice(0, 10) : raw).trim() };
    case 'longtext': return { ok: true, value: String(raw).trim() };
    case 'date': return check(parseDate(raw), 'date illisible');
    case 'int': { const v = parseNumber(raw); return v === null ? bad('nombre illisible') : { ok: true, value: v === undefined ? v : Math.round(v) }; }
    case 'number': return check(parseNumber(raw), 'nombre illisible');
    case 'money': return check(parseMoney(raw), 'montant illisible');
    case 'weight': return check(parseWeightMg(raw), 'poids illisible');
    case 'fineness': return check(parseFineness(raw), 'titre illisible');
    case 'bool': return check(parseBool(raw), 'oui/non attendu');
    case 'phone': return { ok: true, value: parsePhone(raw) };
    case 'email': return check(parseEmail(raw), 'e-mail invalide');
    case 'enum': {
      const v = matchOption(raw, field.options ?? []);
      return v === undefined ? bad('valeur non reconnue') : { ok: true, value: v };
    }
    case 'list': return { ok: true, value: parseList(raw) };
  }
}

// ------------------------------------------------------------------ préparation d'une table
export function prepareTable(
  table: RawTable,
  entity: ImportTable,
  mapping: ColumnMapping,
  ctx: BuildContext,
  existingKeys: Map<string, string> = new Map(),
): PreparedTable {
  const spec = ENTITIES[entity];
  const cols = Object.entries(mapping).filter(([, key]) => key);
  const usedKeys = new Set(cols.map(([, k]) => k));
  const fields = spec.fields.filter((f) => usedKeys.has(f.key));
  const seen = new Map<string, number>();
  const repeats = new Map<string, number>();
  const c: BuildContext = { ...ctx, platform: ctx.platform ?? table.platform ?? detectEshop(table.headers) };
  let prev: Values | undefined;
  const rows: PreparedRow[] = table.rows.map((cells, index) => {
    const values: Values = {};
    const errors: string[] = [];
    const warnings: string[] = [];
    const badFields: string[] = [];
    for (const [col, key] of cols) {
      const field = spec.fields.find((f) => f.key === key);
      if (!field) continue;
      const options = key === '_category' ? mergeOptions(c.categories, field.options ?? []) : field.options;
      const parsed = parseCell({ ...field, options }, cells[table.headers.indexOf(col)]);
      if (!parsed.ok) {
        // Valeur d'énumération inconnue d'un champ facultatif : on continue avec la valeur par défaut
        if (!field.required && field.type === 'enum') warnings.push(parsed.message + ' — valeur par défaut utilisée');
        else { errors.push(parsed.message); badFields.push(key); }
        continue;
      }
      if (parsed.value === undefined) continue;
      const prev = values[key];
      if (prev === undefined) values[key] = parsed.value;
      // Deux colonnes vers le même champ texte (« Adresse 1 », « Adresse 2 ») : concaténées
      else if ((field.type === 'longtext' || field.type === 'text') && typeof prev === 'string') values[key] = `${prev}${field.type === 'text' ? ' ' : '\n\n'}${String(parsed.value)}`;
    }
    if (spec.inherit && prev) {
      const { by, keys } = spec.inherit;
      if (values[by] === undefined || values[by] === prev[by]) for (const k of [by, ...keys]) if (values[k] === undefined && prev[k] !== undefined) values[k] = prev[k];
    }
    prev = values;
    const id = c.newId();
    const record: Record<string, unknown> & { id: string } = { ...spec.defaults(c, values), id };
    for (const [key, value] of Object.entries(values)) if (!key.startsWith('_')) setPath(record, key, value);
    const fin = spec.finalize?.(record, values, c) ?? {};
    errors.push(...(fin.errors ?? []));
    warnings.push(...(fin.warnings ?? []));
    for (const f of spec.fields) {
      if (f.required && !f.key.startsWith('_') && (record[f.key] === undefined || record[f.key] === '') && !badFields.includes(f.key) && !errors.some((e) => e.startsWith(f.label))) {
        errors.push(`${f.label} : obligatoire`);
        badFields.push(f.key);
      }
    }
    const meta = fin.meta ?? {};
    let dedupeKey = spec.dedupeKey?.(record, meta);
    let duplicateOf: string | undefined;
    if (dedupeKey && spec.repeatable) {
      // Même article deux fois dans une commande : 2e ligne = « …#2 » (stable d'un import à l'autre)
      const n = (repeats.get(dedupeKey) ?? 0) + 1;
      repeats.set(dedupeKey, n);
      if (n > 1) dedupeKey = `${dedupeKey}#${n}`;
    }
    if (dedupeKey) {
      duplicateOf = existingKeys.get(dedupeKey) ?? (seen.has(dedupeKey) ? 'file' : undefined);
      if (!seen.has(dedupeKey)) seen.set(dedupeKey, index);
    }
    // Autres identités (identifiant de la boutique, référence) : retrouvent une fiche renommée depuis
    if (!duplicateOf) for (const k of spec.altKeys?.(record, meta) ?? []) if ((duplicateOf = existingKeys.get(k))) break;
    return { index, record, meta, errors, warnings, badFields, dedupeKey, duplicateOf };
  });
  return { entity, rows, fields };
}

/** Champs non vides d'un enregistrement importé, pour compléter une fiche existante sans rien écraser. */
export function fillEmpty(existing: Record<string, unknown>, incoming: Record<string, unknown>): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(incoming)) {
    if (k === 'id' || v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
    const cur = existing[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && cur && typeof cur === 'object' && !Array.isArray(cur)) {
      const sub = fillEmpty(cur as Record<string, unknown>, v as Record<string, unknown>);
      if (Object.keys(sub).length) patch[k] = { ...(cur as object), ...sub };
    } else if (cur === undefined || cur === '' || (Array.isArray(cur) && !cur.length)) patch[k] = v;
    else if (Array.isArray(cur) && Array.isArray(v)) {
      const merged = [...new Set([...cur, ...v])];
      if (merged.length !== cur.length) patch[k] = merged;
    }
  }
  return patch;
}

/** Détection de l'entité d'une table et correspondance automatique des colonnes. */
import { ENTITIES } from './entities';
import { norm } from './normalize';
import type { RawTable } from './read';
import { ESHOP_IGNORED, detectEshop } from './eshop';
import type { EntitySpec, ImportTable } from './types';

/** Colonne source → clé de champ (ou '' = ignorée). */
export type ColumnMapping = Record<string, string>;

/** Champs proposés à l'import (hors champs calculés). */
export const importFields = (entity: ImportTable) => ENTITIES[entity].fields.filter((f) => !f.exportOnly);

const tokens = (s: string) => new Set(norm(s).split(' ').filter(Boolean));

/** Score de ressemblance entre un en-tête et un libellé/synonyme (1 = identique). */
function similarity(header: string, candidate: string): number {
  const h = norm(header), c = norm(candidate);
  if (!h || !c) return 0;
  if (h === c) return 1;
  // « Nom du modèle » ≈ « nom modele » ; « Prix (TTC) » ≈ « prix ttc »
  const ht = tokens(h), ct = tokens(c);
  const stop = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'a', 'en', 'n', 'no', 'num']);
  const hs = [...ht].filter((t) => !stop.has(t)), cs = [...ct].filter((t) => !stop.has(t));
  if (hs.length && hs.join(' ') === cs.join(' ')) return 0.95;
  const inter = cs.filter((t) => ht.has(t)).length;
  if (!inter) return 0;
  const cover = inter / Math.max(cs.length, 1);
  const precision = inter / Math.max(hs.length, 1);
  return cover === 1 ? 0.6 + 0.3 * precision : 0.4 * cover * precision;
}

function fieldScore(header: string, spec: EntitySpec, key: string): number {
  const field = spec.fields.find((f) => f.key === key)!;
  return Math.max(similarity(header, field.label), ...(field.synonyms ?? []).map((s) => similarity(header, s)));
}

/**
 * Correspondance automatique : chaque colonne reçoit le champ le plus ressemblant (seuil 0,6),
 * un champ n'est attribué qu'une fois (meilleur score gagnant).
 */
export function autoMap(table: RawTable, entity: ImportTable, remembered?: ColumnMapping): ColumnMapping {
  const spec = ENTITIES[entity];
  const mapping: ColumnMapping = {};
  const candidates: { header: string; key: string; score: number }[] = [];
  const eshop = detectEshop(table.headers);
  for (const header of table.headers) {
    if (remembered && header in remembered) continue;
    // Colonnes d'une boutique en ligne sans équivalent (type, poids d'expédition en kg, images…) : jamais devinées
    if (eshop && ESHOP_IGNORED.test(norm(header))) continue;
    for (const f of importFields(entity)) {
      const score = fieldScore(header, spec, f.key);
      if (score >= 0.6) candidates.push({ header, key: f.key, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const usedKeys = new Set<string>(Object.values(remembered ?? {}).filter(Boolean));
  for (const c of candidates) {
    if (c.header in mapping || usedKeys.has(c.key)) continue;
    mapping[c.header] = c.key;
    usedKeys.add(c.key);
  }
  for (const h of table.headers) mapping[h] = remembered?.[h] ?? mapping[h] ?? '';
  return mapping;
}

/** Proportion de colonnes reconnues pour une entité (sert à la détection). */
function coverage(table: RawTable, entity: ImportTable): number {
  const spec = ENTITIES[entity];
  let total = 0;
  for (const h of table.headers) total += Math.max(0, ...importFields(entity).map((f) => fieldScore(h, spec, f.key)));
  return total / Math.max(table.headers.length, 1);
}

/** Entité la plus probable : nom de la feuille, puis ressemblance des colonnes. */
export function detectEntity(table: RawTable, hint?: ImportTable): { entity: ImportTable | null; confidence: number } {
  if (hint) return { entity: hint, confidence: 1 };
  const name = norm(table.name);
  let best: { entity: ImportTable | null; confidence: number } = { entity: null, confidence: 0 };
  for (const spec of Object.values(ENTITIES)) {
    if (spec.exportOnly) continue;
    const byName = spec.detect.some((d) => name === d || name.split(' ').includes(d) || name.includes(d)) ? 0.5 : 0;
    const score = byName + coverage(table, spec.table);
    if (score > best.confidence) best = { entity: spec.table, confidence: score };
  }
  return best.confidence >= 0.45 ? best : { entity: null, confidence: best.confidence };
}

/** Empreinte stable des en-têtes (mémorisation des correspondances). */
export function headerHash(entity: ImportTable, headers: string[]): string {
  const s = entity + '|' + headers.map(norm).sort().join('|');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

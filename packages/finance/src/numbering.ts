import { NUMBER_PREFIX } from './params';
import type { InvoiceKind } from './types';

export interface ParsedNumber {
  kind: InvoiceKind;
  series: string;
  year: number;
  seq: number;
}

const PREFIX_TO_KIND: Record<string, InvoiceKind> = Object.fromEntries(
  Object.entries(NUMBER_PREFIX).map(([k, p]) => [p, k as InvoiceKind]),
);

const NUMBER_RE = /^(F|AV|DV|AC)-([A-Za-z0-9]+)-(\d{4})-(\d{4,})$/;

/** formatNumber('invoice', 'A', 2026, 1) → « F-A-2026-0001 ». */
export function formatNumber(kind: InvoiceKind, series: string, year: number, seq: number): string {
  if (!/^[A-Za-z0-9]+$/.test(series)) throw new RangeError(`Série invalide : « ${series} » (lettres et chiffres uniquement)`);
  if (!Number.isInteger(year) || year < 1000 || year > 9999) throw new RangeError(`Année invalide : ${year}`);
  if (!Number.isInteger(seq) || seq < 1) throw new RangeError(`Numéro d'ordre invalide : ${seq}`);
  return `${NUMBER_PREFIX[kind]}-${series}-${year}-${String(seq).padStart(4, '0')}`;
}

/** Analyse un numéro ; null s'il ne suit pas le format. */
export function parseNumber(num: string): ParsedNumber | null {
  const m = NUMBER_RE.exec(num.trim());
  if (!m) return null;
  return { kind: PREFIX_TO_KIND[m[1]!]!, series: m[2]!, year: Number(m[3]), seq: Number(m[4]) };
}

/** Prochain numéro d'ordre pour (type, série, année) : max existant + 1 (1 si aucun). */
export function nextSeq(existingNumbers: readonly string[], kind: InvoiceKind, series: string, year: number): number {
  let max = 0;
  for (const n of existingNumbers) {
    const p = parseNumber(n);
    if (p && p.kind === kind && p.series === series && p.year === year && p.seq > max) max = p.seq;
  }
  return max + 1;
}

export interface ContinuityIssue {
  kind: InvoiceKind;
  series: string;
  year: number;
  /** Numéros d'ordre absents entre 1 et le plus grand utilisé. */
  missing: number[];
  /** Numéros d'ordre utilisés plusieurs fois. */
  duplicates: number[];
}

export interface ContinuityReport {
  ok: boolean;
  issues: ContinuityIssue[];
  /** Numéros illisibles (format inattendu). */
  invalid: string[];
}

/** Vérifie la continuité de la numérotation, par type / série / année : trous et doublons. */
export function checkContinuity(numbers: readonly string[]): ContinuityReport {
  const groups = new Map<string, { kind: InvoiceKind; series: string; year: number; seqs: number[] }>();
  const invalid: string[] = [];
  for (const n of numbers) {
    const p = parseNumber(n);
    if (!p) {
      invalid.push(n);
      continue;
    }
    const key = `${p.kind}|${p.series}|${p.year}`;
    const g = groups.get(key) ?? { kind: p.kind, series: p.series, year: p.year, seqs: [] };
    g.seqs.push(p.seq);
    groups.set(key, g);
  }
  const issues: ContinuityIssue[] = [];
  for (const g of groups.values()) {
    const seen = new Set<number>();
    const dup = new Set<number>();
    for (const s of g.seqs) (seen.has(s) ? dup : seen).add(s);
    const max = Math.max(...g.seqs);
    const missing: number[] = [];
    for (let i = 1; i <= max; i++) if (!seen.has(i)) missing.push(i);
    if (missing.length || dup.size) {
      issues.push({ kind: g.kind, series: g.series, year: g.year, missing, duplicates: [...dup].sort((a, b) => a - b) });
    }
  }
  issues.sort((a, b) => `${a.kind}|${a.series}|${a.year}`.localeCompare(`${b.kind}|${b.series}|${b.year}`));
  return { ok: issues.length === 0 && invalid.length === 0, issues, invalid };
}

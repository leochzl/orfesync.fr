import { norm } from './normalize';
import type { EnumOption } from './types';

// ------------------------------------------------------------------ valeurs d'énumération
/** Options de l'atelier + options fournies : une valeur commune prend le nom de l'atelier et garde les synonymes fournis. */
export function mergeOptions(own: EnumOption[] | undefined, base: EnumOption[]): EnumOption[] {
  if (!own?.length) return base;
  const byValue = new Map(base.map((o) => [o.value, o]));
  const mine = own.map((o) => { const b = byValue.get(o.value); return b ? { ...o, synonyms: [b.label, ...(b.synonyms ?? []), ...(o.synonyms ?? [])] } : o; });
  const seen = new Set(own.map((o) => o.value));
  return [...mine, ...base.filter((o) => !seen.has(o.value))];
}

export function matchOption(raw: unknown, options: EnumOption[]): string | undefined {
  const n = norm(raw);
  if (!n) return undefined;
  const exact = options.find((o) => norm(o.value) === n || norm(o.label) === n || o.synonyms?.some((s) => norm(s) === n));
  if (exact) return exact.value;
  // « Argent massif 925 » → argent ; « Boucles d'oreilles pendantes » → boucles
  const contains = options.filter((o) => [o.label, ...(o.synonyms ?? [])].some((s) => norm(s).length > 2 && (n.includes(norm(s)) || norm(s).includes(n))));
  if (contains.length === 1) return contains[0]!.value;
  if (contains.length > 1) {
    const longest = contains.map((o) => ({ o, len: Math.max(...[o.label, ...(o.synonyms ?? [])].map((s) => (n.includes(norm(s)) ? norm(s).length : 0))) })).sort((a, b) => b.len - a.len);
    if (longest[0]!.len > (longest[1]?.len ?? 0)) return longest[0]!.o.value;
  }
  return undefined;
}


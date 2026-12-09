/**
 * JSON canonique : clés d'objet triées récursivement (ordre des codes UTF-16, comme `Array.prototype.sort`),
 * propriétés `undefined` (et fonctions) omises, aucun espace. Les tableaux gardent leur ordre ;
 * un `undefined` dans un tableau devient `null` (comme JSON.stringify).
 * Les nombres non finis (NaN, ±Infinity) sont refusés : ils ne survivraient pas à un aller-retour JSON
 * et rendraient l'empreinte ambiguë.
 */
export function canonicalJson(value: unknown): string {
  const out = encode(value);
  if (out === undefined) throw new TypeError('canonicalJson : valeur non sérialisable');
  return out;
}

function encode(value: unknown): string | undefined {
  if (value === null) return 'null';
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') return undefined;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError(`canonicalJson : nombre non fini (${value})`);
    return JSON.stringify(value);
  }
  if (typeof value === 'bigint') throw new TypeError('canonicalJson : bigint non pris en charge');
  if (typeof value !== 'object') return JSON.stringify(value);
  const withJson = value as { toJSON?: () => unknown };
  if (typeof withJson.toJSON === 'function') return encode(withJson.toJSON());
  if (Array.isArray(value)) return `[${value.map((v) => encode(v) ?? 'null').join(',')}]`;
  const obj = value as Record<string, unknown>;
  const parts: string[] = [];
  for (const key of Object.keys(obj).sort()) {
    const v = encode(obj[key]);
    if (v !== undefined) parts.push(`${JSON.stringify(key)}:${v}`);
  }
  return `{${parts.join(',')}}`;
}

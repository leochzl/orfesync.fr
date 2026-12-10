/**
 * Conversions tolérantes des valeurs saisies dans Excel, Numbers ou Google Sheets (formats français en priorité).
 * Chaque fonction renvoie `undefined` pour une cellule vide et `null` pour une valeur illisible.
 */

/** Minuscules, sans accents, espaces compactés — pour comparer des libellés. */
export const norm = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[’'`]/g, ' ')
    .replace(/[^a-z0-9%+]+/g, ' ')
    .trim();

export const isBlank = (v: unknown) => v === undefined || v === null || String(v).trim() === '' || /^(-|—|n\/a|na|null|undefined)$/i.test(String(v).trim());

const MONTHS: Record<string, number> = {
  janvier: 1, janv: 1, jan: 1, fevrier: 2, fevr: 2, fev: 2, feb: 2, mars: 3, mar: 3, avril: 4, avr: 4, apr: 4, mai: 5, may: 5, juin: 6, jun: 6,
  juillet: 7, juil: 7, jul: 7, aout: 8, aou: 8, aug: 8, septembre: 9, sept: 9, sep: 9, octobre: 10, oct: 10, novembre: 11, nov: 11,
  decembre: 12, dec: 12, january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');
const validYmd = (y: number, m: number, d: number) => {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const ymd = (y: number, m: number, d: number) => (validYmd(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null);
const fullYear = (y: number) => (y < 100 ? (y > (new Date().getFullYear() % 100) + 5 ? 1900 + y : 2000 + y) : y);

/** Numéro de série Excel (jours depuis le 30/12/1899). */
function fromExcelSerial(n: number): string | null {
  if (n < 1 || n > 80000) return null;
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Date → `AAAA-MM-JJ`. Accepte : 12/03/2024, 12-03-24, 12.03.2024, 2024-03-12, 12 mars 2024, mars 12 2024,
 * « March 12, 2024 », date ISO avec heure, numéro de série Excel, objet Date. Ordre jour/mois français par défaut.
 */
export function parseDate(v: unknown): string | null | undefined {
  if (isBlank(v)) return undefined;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : ymd(v.getFullYear(), v.getMonth() + 1, v.getDate());
  if (typeof v === 'number') return fromExcelSerial(v);
  let s = String(v).trim();
  // Plage « 12/03/2024 → 15/03/2024 » : on garde le début
  s = s.split(/\s*(?:→|->)\s*/)[0]!.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (m) return ymd(+m[1]!, +m[2]!, +m[3]!);
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})(?:\s.*)?$/);
  if (m) {
    const y = fullYear(+m[3]!);
    const a = +m[1]!, b = +m[2]!;
    return ymd(y, b, a) ?? ymd(y, a, b); // JJ/MM d'abord, MM/JJ si impossible
  }
  if (/^\d+(\.\d+)?$/.test(s)) return fromExcelSerial(Number(s));
  const words = norm(s).replace(/\b(\d{1,2})(er|e|eme)\b/g, '$1').replace(/\b(le|at|a)\b/g, ' ').split(/\s+/).filter(Boolean);
  const nums = words.filter((w) => /^\d+$/.test(w)).map(Number);
  const month = words.map((w) => MONTHS[w]).find((x) => x !== undefined);
  if (month && nums.length >= 2) {
    const year = nums.find((n) => n > 31) ?? fullYear(nums[1]!);
    const day = nums.find((n) => n <= 31 && n !== year)!;
    return ymd(year, month, day);
  }
  return null;
}

/** Nombre au format FR ou EN : « 1 234,50 », « 1,234.50 », « 12,5 km ». */
export function parseNumber(v: unknown): number | null | undefined {
  if (isBlank(v)) return undefined;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  let s = String(v).replace(/[\s  ]/g, '').replace(/[^\d,.\-]/g, '');
  if (!/\d/.test(s)) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc > -1) s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (s.split('.').length > 2) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : null;
}

/** Montant en euros → centimes. */
export function parseMoney(v: unknown): number | null | undefined {
  const n = parseNumber(v);
  return n == null ? n : Math.round(n * 100);
}

const TRUE = new Set(['oui', 'o', 'yes', 'y', 'true', 'vrai', 'x', '1', 'ok', 'fait', 'coche', 'checked', 'done', 'v']);
const FALSE = new Set(['non', 'n', 'no', 'false', 'faux', '0', 'unchecked', '']);
export function parseBool(v: unknown): boolean | null | undefined {
  if (v === undefined || v === null || String(v).trim() === '') return undefined;
  if (typeof v === 'boolean') return v;
  const s = String(v).trim();
  if (/^[✓✔☑✅]$/.test(s)) return true;
  if (/^[✗✘☐❌]$/.test(s)) return false;
  const n = norm(s);
  if (TRUE.has(n)) return true;
  if (FALSE.has(n)) return false;
  return null;
}

/** Téléphone : chiffres regroupés à la française quand c'est un numéro FR. */
export function parsePhone(v: unknown): string | undefined {
  if (isBlank(v)) return undefined;
  let s = String(v).trim();
  if (typeof v === 'number' || /^\d{9}$/.test(s)) s = '0' + String(v).replace(/^0?/, ''); // Excel a mangé le 0 initial
  const d = s.replace(/[^\d+]/g, '');
  const fr = d.startsWith('+33') ? '0' + d.slice(3) : d.startsWith('0033') ? '0' + d.slice(4) : d;
  if (/^0\d{9}$/.test(fr)) return fr.replace(/(\d{2})(?=\d)/g, '$1 ');
  return s;
}

export function parseEmail(v: unknown): string | null | undefined {
  if (isBlank(v)) return undefined;
  const s = String(v).trim().replace(/^mailto:/i, '');
  const m = s.match(/[^\s<>()"',;]+@[^\s<>()"',;]+\.[a-z]{2,}/i);
  return m ? m[0].toLowerCase() : null;
}

/** Liste « a, b ; c » → tableau de libellés. */
export const parseList = (v: unknown): string[] =>
  isBlank(v) ? [] : String(v).split(/\s*[,;\n|]\s*/).map((x) => x.trim()).filter(Boolean);

/**
 * « MARTIN Léo », « Léo Martin », « Martin, Léo », « Léo MARTIN » → { firstName, lastName }.
 * Un mot entièrement en majuscules est considéré comme le nom de famille.
 */
export function splitFullName(v: unknown): { firstName?: string; lastName?: string } {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return {};
  if (s.includes(',')) {
    const [last, first] = s.split(',').map((x) => x.trim());
    return { lastName: capitalizeName(last!), firstName: first ? capitalizeName(first) : undefined };
  }
  const parts = s.split(' ');
  if (parts.length === 1) return { lastName: capitalizeName(parts[0]!) };
  const upper = parts.filter((p) => p.length > 1 && p === p.toUpperCase() && /\p{L}/u.test(p));
  if (upper.length && upper.length < parts.length) {
    return { lastName: capitalizeName(upper.join(' ')), firstName: parts.filter((p) => !upper.includes(p)).join(' ') };
  }
  return { firstName: parts[0], lastName: capitalizeName(parts.slice(1).join(' ')) };
}

/** « MARTIN-DUPONT » → « Martin-Dupont » ; laisse « de La Fontaine » tel quel s'il est déjà en casse mixte. */
export function capitalizeName(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/** Poids en grammes (« 3,2 », « 3,2 g », « 3200 mg », « 0,5 kg ») → milligrammes entiers. */
export function parseWeightMg(v: unknown): number | null | undefined {
  if (isBlank(v)) return undefined;
  const unit = typeof v === 'string' ? norm(v).match(/(mg|kg|g|gr|grammes?)\s*$/)?.[1] : undefined;
  const n = parseNumber(v);
  if (n == null) return n;
  if (n < 0) return null;
  return Math.round(n * (unit === 'mg' ? 1 : unit === 'kg' ? 1_000_000 : 1000));
}

const CARATS: Record<number, number> = { 24: 999, 22: 916, 18: 750, 14: 585, 10: 417, 9: 375 };
/** Titre (‰) : « 750 », « 18k », « 18 carats », « 0,925 », « 92,5 % », « 925/1000 », « Argent 925 ». */
export function parseFineness(v: unknown): number | null | undefined {
  if (isBlank(v)) return undefined;
  const s = norm(v);
  const k = s.match(/(\d{1,2})\s*(k|kt|ct|carats?)\b/);
  if (k) return CARATS[Number(k[1])] ?? null;
  const pct = /%/.test(String(v));
  const thousand = String(v).match(/(\d{3})\s*\/\s*1000/);
  if (thousand) return Number(thousand[1]);
  const n = parseNumber(String(v).replace(/[^\d,.\s]/g, ' ').trim().split(/\s+/).find((x) => /\d/.test(x)));
  if (n == null) return null;
  const permille = pct ? n * 10 : n <= 1 ? n * 1000 : n;
  const r = Math.round(permille);
  return r > 0 && r <= 1000 ? r : null;
}

import { parseEurosToCents, parseGramsToMg, type Metal } from '@orfesync/metals';
import type { Client, LocalStore, Model, TableName, Variant } from '@orfesync/db-local';

/** Lecture CSV tolérante : séparateur ; , ou tabulation détecté, guillemets, BOM, fins de ligne Windows. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => first.split(c).length - 1;
  const sep = [';', ',', '\t'].sort((a, b) => count(b) - count(a))[0]!;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
  return rows;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Colonnes reconnues (en-têtes usuels d'un tableur). */
export const CATALOG_FIELDS = {
  name: ['nom', 'modele', 'produit', 'article', 'designation', 'name', 'titre'],
  collection: ['collection', 'gamme'],
  category: ['categorie', 'type', 'category'],
  variant: ['declinaison', 'variante', 'taille', 'option', 'variant'],
  metal: ['metal', 'matiere', 'matière'],
  fineness: ['titre', 'titrage', 'carats', 'purete', 'fineness'],
  weight: ['poids', 'poidsg', 'weight', 'grammes'],
  pricePublic: ['prix', 'prixpublic', 'prixttc', 'prixdevente', 'price', 'pvp'],
  pricePro: ['prixpro', 'prixrevendeur', 'prixgros', 'wholesale'],
} as const;

export const CLIENT_FIELDS = {
  name: ['nom', 'lastname', 'name', 'raisonsociale', 'boutique', 'societe'],
  firstName: ['prenom', 'firstname'],
  email: ['email', 'mail', 'courriel', 'adressemail'],
  phone: ['telephone', 'tel', 'portable', 'mobile', 'phone'],
  address: ['adresse', 'address', 'rue'],
  postalCode: ['codepostal', 'cp', 'zip', 'postalcode'],
  city: ['ville', 'city', 'commune'],
  kind: ['type', 'kind', 'categorie'],
  siret: ['siret'],
  notes: ['notes', 'commentaire', 'remarques'],
} as const;

/** Associe chaque champ à l'index de la colonne d'en-tête correspondante (−1 si absente). */
export function mapHeaders<F extends Record<string, readonly string[]>>(header: string[], fields: F): Record<keyof F, number> {
  const h = header.map(norm);
  const out = {} as Record<keyof F, number>;
  const used = new Set<number>();
  for (const [field, aliases] of Object.entries(fields) as [keyof F, readonly string[]][]) {
    const i = h.findIndex((x, j) => !used.has(j) && aliases.some((a) => x === norm(a)));
    const j = i >= 0 ? i : h.findIndex((x, k) => !used.has(k) && aliases.some((a) => x.startsWith(norm(a))));
    out[field] = j;
    if (j >= 0) used.add(j);
  }
  return out;
}

const METAL_WORDS: [RegExp, Metal][] = [[/\bor\b|gold|\bau\b/i, 'au'], [/argent|silver|\bag\b/i, 'ag'], [/platine|platinum|\bpt\b/i, 'pt'], [/palladium|\bpd\b/i, 'pd'], [/laiton|brass/i, 'brass'], [/cuivre|copper/i, 'copper'], [/acier|steel|inox/i, 'steel']];
export function parseMetal(s: string): Metal | undefined {
  if (!s) return undefined;
  return METAL_WORDS.find(([re]) => re.test(s))?.[1] ?? 'other';
}
const CARATS: Record<string, number> = { '24': 999, '22': 916, '18': 750, '14': 585, '9': 375 };
export function parseFineness(s: string): number | undefined {
  if (!s) return undefined;
  const k = /(\d+)\s*(k|ct|carats?)\b/i.exec(s);
  if (k) return CARATS[k[1]!];
  const n = Number(s.replace(/[^\d]/g, ''));
  return n > 0 && n <= 1000 ? n : undefined;
}

const CATEGORY_WORDS: [RegExp, Model['category']][] = [[/collier|sautoir|chaine/i, 'collier'], [/bracelet|jonc|manchette/i, 'bracelet'], [/bague|alliance|anneau/i, 'bague'], [/boucle|creole|puce|oreille/i, 'boucles'], [/cheville/i, 'cheville'], [/pendentif|medaille/i, 'pendentif'], [/broche/i, 'broche'], [/porte.?cl/i, 'porte_cles']];
export const parseCategory = (s: string, name = ''): Model['category'] => CATEGORY_WORDS.find(([re]) => re.test(s) || re.test(name))?.[1] ?? 'autre';

export type ImportPlan<T> = { rows: T[]; skipped: { line: number; reason: string }[] };

export interface CatalogRow { name: string; collection?: string; category: Model['category']; variant: string; metal?: Metal; fineness?: number; weightMg?: number; pricePublicCents: number; priceProCents: number }

/** Lignes de catalogue : une ligne = une déclinaison ; les lignes de même nom forment un modèle. */
export function planCatalog(table: string[][], coefPro = 0.5): ImportPlan<CatalogRow> {
  const [header = [], ...lines] = table;
  const m = mapHeaders(header, CATALOG_FIELDS);
  const get = (r: string[], k: keyof typeof CATALOG_FIELDS) => (m[k] >= 0 ? (r[m[k]] ?? '') : '');
  const rows: CatalogRow[] = [];
  const skipped: ImportPlan<CatalogRow>['skipped'] = [];
  if (m.name < 0) return { rows, skipped: [{ line: 1, reason: 'Colonne « Nom » introuvable.' }] };
  lines.forEach((r, i) => {
    const name = get(r, 'name');
    if (!name) return skipped.push({ line: i + 2, reason: 'Nom vide' });
    const pub = parseEurosToCents(get(r, 'pricePublic')) ?? 0;
    const pro = parseEurosToCents(get(r, 'pricePro')) ?? Math.round(pub * coefPro);
    const metal = parseMetal(get(r, 'metal'));
    rows.push({
      name,
      collection: get(r, 'collection') || undefined,
      category: parseCategory(get(r, 'category'), name),
      variant: get(r, 'variant') || 'Unique',
      metal,
      fineness: metal && ['au', 'ag', 'pt', 'pd'].includes(metal) ? parseFineness(get(r, 'fineness')) : undefined,
      weightMg: parseGramsToMg(get(r, 'weight')) ?? undefined,
      pricePublicCents: pub,
      priceProCents: pro,
    });
  });
  return { rows, skipped };
}

export interface ClientRow { kind: Client['kind']; name: string; firstName?: string; email?: string; phone?: string; address?: Client['address']; siret?: string; notes?: string }

export function planClients(table: string[][]): ImportPlan<ClientRow> {
  const [header = [], ...lines] = table;
  const m = mapHeaders(header, CLIENT_FIELDS);
  const get = (r: string[], k: keyof typeof CLIENT_FIELDS) => (m[k] >= 0 ? (r[m[k]] ?? '') : '');
  const rows: ClientRow[] = [];
  const skipped: ImportPlan<ClientRow>['skipped'] = [];
  if (m.name < 0 && m.email < 0) return { rows, skipped: [{ line: 1, reason: 'Colonnes « Nom » ou « E-mail » introuvables.' }] };
  lines.forEach((r, i) => {
    const name = get(r, 'name') || get(r, 'email');
    if (!name) return skipped.push({ line: i + 2, reason: 'Ni nom ni e-mail' });
    const email = get(r, 'email').toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return skipped.push({ line: i + 2, reason: `E-mail invalide : ${email}` });
    const kindRaw = norm(get(r, 'kind'));
    const siret = get(r, 'siret').replace(/\s/g, '');
    const address = { line1: get(r, 'address') || undefined, postalCode: get(r, 'postalCode') || undefined, city: get(r, 'city') || undefined };
    rows.push({
      kind: /boutique|pro|revendeur|b2b|magasin|societe/.test(kindRaw) || siret ? 'b2b' : 'b2c',
      name,
      ...(get(r, 'firstName') ? { firstName: get(r, 'firstName') } : {}),
      ...(email ? { email } : {}),
      ...(get(r, 'phone') ? { phone: get(r, 'phone') } : {}),
      ...(Object.values(address).some(Boolean) ? { address } : {}),
      ...(siret ? { siret } : {}),
      ...(get(r, 'notes') ? { notes: get(r, 'notes') } : {}),
    });
  });
  return { rows, skipped };
}

/** Écrit un import en un lot et le journalise (table importBatches) pour pouvoir l'annuler. */
export async function applyImport(store: LocalStore, source: string, plan: { catalog?: CatalogRow[]; clients?: ClientRow[] }) {
  const created: { table: TableName; id: string; hlc: string }[] = [];
  const existingClients = new Set(store.all('clients').filter((c) => !c.deletedAt && c.email).map((c) => c.email!.toLowerCase()));
  const existingModels = new Map(store.all('models').filter((m) => !m.deletedAt).map((m) => [m.name.toLowerCase(), m]));
  await store.batch((b) => {
    const track = <T extends { id: string; hlc: string }>(table: TableName, r: T) => (created.push({ table, id: r.id, hlc: r.hlc }), r);
    for (const c of plan.clients ?? []) {
      if (c.email && existingClients.has(c.email)) continue;
      track('clients', b.insert('clients', c));
      if (c.email) existingClients.add(c.email);
    }
    const models = new Map<string, Model>();
    for (const r of plan.catalog ?? []) {
      const key = r.name.toLowerCase();
      let model = models.get(key) ?? existingModels.get(key);
      if (!model) {
        model = track('models', b.insert('models', { name: r.name, collection: r.collection, category: r.category, photoBlobIds: [], published: false, bom: [], laborMinutes: 0 }));
        models.set(key, model);
      }
      track('variants', b.insert('variants', { modelId: model.id, label: r.variant, metal: r.metal, fineness: r.fineness, refWeightMg: r.weightMg, pricePublicCents: r.pricePublicCents, priceProCents: r.priceProCents, priceMode: 'manual' } as Omit<Variant, 'id' | 'createdAt' | 'updatedAt' | 'hlc' | 'deviceId'>));
    }
    if (created.length) b.insert('importBatches', { source, startedAt: new Date().toISOString(), created });
  });
  return created.length;
}

/** Annule un import : supprime (logiquement) ce qu'il a créé et qui n'a pas été modifié depuis. */
export async function undoImport(store: LocalStore, batchId: string): Promise<{ removed: number; kept: number }> {
  const batch = store.get('importBatches', batchId);
  if (!batch || batch.undoneAt) return { removed: 0, kept: 0 };
  let removed = 0;
  let kept = 0;
  for (const c of batch.created) {
    const cur = store.get(c.table, c.id) as { hlc: string; deletedAt?: string } | undefined;
    if (!cur || cur.deletedAt) continue;
    if (cur.hlc !== c.hlc) { kept++; continue; }
    await store.remove(c.table, c.id);
    removed++;
  }
  await store.update('importBatches', batchId, { undoneAt: new Date().toISOString() });
  return { removed, kept };
}

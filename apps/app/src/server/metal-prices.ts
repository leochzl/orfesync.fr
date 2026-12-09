import 'server-only';
import { desc, eq } from 'drizzle-orm';
import { schema, type createDb } from '@orfesync/db-server';

type Db = ReturnType<typeof createDb>;
const TROY_OZ_G = 31.1034768;
const SYMBOLS = { au: 'XAU', ag: 'XAG', pt: 'XPT', pd: 'XPD' } as const;

/**
 * Cours des métaux précieux (docs/2_ARCHITECTURE.md §9) : fournisseur configurable, saisie manuelle en repli dans l'app.
 * Fournisseur par défaut : API au format « metalpriceapi » (base EUR, taux par once troy) — METAL_PRICE_API_KEY,
 * METAL_PRICE_API_URL facultatif. Sans clé : rien n'est récupéré (0).
 */
export async function fetchMetalPrices(db: Db, now = new Date()): Promise<number> {
  const key = process.env.METAL_PRICE_API_KEY;
  if (!key) return 0;
  const base = process.env.METAL_PRICE_API_URL ?? 'https://api.metalpriceapi.com/v1/latest';
  const url = new URL(base);
  url.searchParams.set('api_key', key);
  url.searchParams.set('base', 'EUR');
  url.searchParams.set('currencies', Object.values(SYMBOLS).join(','));
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`cours ${r.status}`);
  const j = (await r.json()) as { rates?: Record<string, number> };
  const date = now.toISOString().slice(0, 10);
  let n = 0;
  for (const [metal, sym] of Object.entries(SYMBOLS)) {
    const rate = j.rates?.[sym];
    if (!rate || rate <= 0) continue;
    const pricePerGramCents = Math.round((1 / rate / TROY_OZ_G) * 100);
    await db
      .insert(schema.metalPrice)
      .values({ date, metal, pricePerGramCents, source: url.host })
      .onConflictDoUpdate({ target: [schema.metalPrice.date, schema.metalPrice.metal], set: { pricePerGramCents, source: url.host } });
    n++;
  }
  return n;
}

/** Derniers cours connus (un par métal) et ceux de la veille pour la variation. */
export async function latestPrices(db: Db) {
  const out: { metal: string; date: string; pricePerGramCents: number; source: string; previousCents?: number }[] = [];
  for (const metal of Object.keys(SYMBOLS)) {
    const rows = await db.select().from(schema.metalPrice).where(eq(schema.metalPrice.metal, metal)).orderBy(desc(schema.metalPrice.date)).limit(2);
    if (rows[0]) out.push({ metal, date: rows[0].date, pricePerGramCents: rows[0].pricePerGramCents, source: rows[0].source, previousCents: rows[1]?.pricePerGramCents });
  }
  return out;
}

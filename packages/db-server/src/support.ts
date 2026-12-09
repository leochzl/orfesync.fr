import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

export * from './support-constants';

/** Clés de contexte technique acceptées (tout le reste est ignoré) — jamais de donnée métier. */
const CONTEXT_KEYS = ['appVersion', 'screen', 'userAgent', 'platform', 'language', 'viewport', 'online', 'standalone', 'storage', 'lastBackupAt', 'timezone'] as const;

/** Ne garde que le contexte technique attendu, borné en taille ; l'écran est réduit au chemin (sans paramètres ni ancre). */
export function sanitizeSupportContext(input: unknown): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  if (!input || typeof input !== 'object') return out;
  const src = input as Record<string, unknown>;
  for (const k of CONTEXT_KEYS) {
    const v = src[k];
    if (typeof v === 'boolean' || typeof v === 'number') out[k] = v;
    else if (typeof v === 'string') out[k] = (k === 'screen' ? v.split(/[?#]/)[0]! : v).slice(0, 300);
  }
  return out;
}

/** Prochain numéro lisible de demande (commence à 1001). */
export async function nextTicketNumber(db: NodePgDatabase<typeof schema>) {
  const [row] = await db.select({ n: sql<number>`coalesce(max(${schema.supportTicket.number}), 1000)::int` }).from(schema.supportTicket);
  return (row?.n ?? 1000) + 1;
}


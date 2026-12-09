import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

type Db = NodePgDatabase<typeof schema>;

/** Réglages de l'admin (table `app_setting`) et leurs valeurs par défaut. */
export const SETTING_DEFAULTS = {
  'trial.defaultDays': 30,
  'invite.validityDays': 7,
} as const;
export type SettingKey = keyof typeof SETTING_DEFAULTS;

export async function getSettings(db: Db): Promise<Record<SettingKey, number>> {
  const keys = Object.keys(SETTING_DEFAULTS) as SettingKey[];
  const rows = await db.select().from(schema.appSetting).where(inArray(schema.appSetting.key, keys));
  const out = { ...SETTING_DEFAULTS } as Record<SettingKey, number>;
  for (const r of rows) if (typeof r.value === 'number') out[r.key as SettingKey] = r.value;
  return out;
}

export async function setSetting(db: Db, key: string, value: unknown) {
  await db.insert(schema.appSetting).values({ key, value, updatedAt: new Date() }).onConflictDoUpdate({ target: schema.appSetting.key, set: { value, updatedAt: new Date() } });
}

/** Marque l'exécution d'une tâche planifiée (`cron.daily`, `cron.hourly`) : affichée dans Admin › Santé. Ne lève jamais. */
export async function markCronRun(db: Db, name: 'daily' | 'hourly', result: unknown) {
  await setSetting(db, `cron.${name}`, { at: new Date().toISOString(), result }).catch((e) => console.error('[cron:mark]', e));
}

export async function getSetting<T = unknown>(db: Db, key: string): Promise<{ value: T; updatedAt: Date } | null> {
  const [r] = await db.select().from(schema.appSetting).where(eq(schema.appSetting.key, key));
  return r ? { value: r.value as T, updatedAt: r.updatedAt } : null;
}

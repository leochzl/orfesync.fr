'use client';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { WORKSHOP_ID, type EntityMap, type TableName, type Workshop } from '@orfesync/db-local';
import { useData } from './data';
import { DEFAULT_WORKSHOP } from './domain/workshop';

const EMPTY: never[] = [];

export function useTable<K extends TableName>(t: K): EntityMap[K][] {
  const store = useData((s) => s.store);
  const subscribe = useCallback((cb: () => void) => (store ? store.subscribe(t, cb) : () => {}), [store, t]);
  const get = useCallback(() => (store ? store.all(t) : (EMPTY as EntityMap[K][])), [store, t]);
  return useSyncExternalStore(subscribe, get, () => EMPTY as EntityMap[K][]);
}

export function useRecord<K extends TableName>(t: K, id: string | null | undefined): EntityMap[K] | undefined {
  const rows = useTable(t);
  return useMemo(() => (id ? rows.find((r) => r.id === id) : undefined), [rows, id]);
}

export function useById<K extends TableName>(t: K): Map<string, EntityMap[K]> {
  const rows = useTable(t);
  return useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
}

/** Réglages de l'atelier, complétés par les valeurs par défaut. */
export function useWorkshop(): Workshop & { configured: boolean } {
  const rows = useTable('workshop');
  return useMemo(() => {
    const w = rows.find((r) => r.id === WORKSHOP_ID);
    return { ...DEFAULT_WORKSHOP, ...(w ?? {}), configured: !!w?.onboardedAt } as Workshop & { configured: boolean };
  }, [rows]);
}

import { appendEntry, draftFromMovement, paramsAt, type CounterpartySnapshot, type DraftContext, type RegistryEntry } from '@orfesync/registry';
import type { BatchWriter, Counterparty, LocalStore, MovementRecord, RegistryRecord } from '@orfesync/db-local';
import { useData } from '../data';

/**
 * Écritures du livre telles qu'empreintées (sans les champs techniques de la base locale : createdAt, hlc…).
 * À utiliser pour `verifyChain`, `appendEntry`, `toCsv`, `totalsByMetal`.
 */
export function registryEntries(store: LocalStore): RegistryEntry[] {
  return store.all('registry').map(({ createdAt: _c, updatedAt: _u, hlc: _h, deviceId: _d, deletedAt: _x, ...e }) => e as RegistryEntry);
}

/** Lettre de série de cet appareil (registre chaîné par série, comme la numérotation). */
export function deviceLetter(store: LocalStore): string {
  const deviceId = useData.getState().deviceId;
  return store.all('deviceSeries').find((s) => s.deviceId === deviceId && !s.deletedAt)?.letter ?? 'A';
}

export function counterpartySnapshot(c: Counterparty | undefined, fallback: CounterpartySnapshot = { kind: 'anonymous', name: 'Client de passage' }): CounterpartySnapshot {
  if (!c) return fallback;
  const address = [c.address?.line1, c.address?.postalCode, c.address?.city].filter(Boolean).join(' ') || undefined;
  return {
    kind: c.kind,
    name: [c.firstName, c.name].filter(Boolean).join(' '),
    ...(address ? { address } : {}),
    ...(c.idDocument?.type && c.idDocument.number ? { idDocument: c.idDocument } : {}),
  };
}

/**
 * Livre de police (docs/6_REGISTRES_LEGAUX.md) : pour chaque mouvement écrit, ajoute l'écriture correspondante
 * (s'il relève du livre : métal précieux, nature concernée) dans la chaîne de la série de l'appareil.
 * À appeler dans le MÊME lot que les mouvements : tout ou rien.
 */
export function recordRegistry(
  b: BatchWriter,
  store: LocalStore,
  items: { movement: MovementRecord; ctx: DraftContext }[],
): RegistryRecord[] {
  if (!store.get('workshop', 'workshop')?.preciousMetals) return [];
  const series = deviceLetter(store);
  const chain: RegistryEntry[] = registryEntries(store).filter((e) => e.series === series);
  const out: RegistryRecord[] = [];
  for (const { movement, ctx } of items) {
    const draft = draftFromMovement(movement, ctx, paramsAt(movement.at.slice(0, 10)));
    if (!draft) continue;
    const entry = appendEntry(chain, draft, { id: b.newId(), series });
    chain.push(entry);
    out.push(b.insert('registry', entry as never) as RegistryRecord);
  }
  return out;
}

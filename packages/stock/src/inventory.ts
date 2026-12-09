export interface InventoryDiff {
  /** Attendues et scannées (ordre de la liste attendue). */
  found: string[];
  /** Attendues mais non scannées. */
  missing: string[];
  /** Scannées mais non attendues à cet emplacement (ordre de scan). */
  unexpected: string[];
}

/** Écart d'inventaire entre les pièces attendues à un emplacement et les pièces scannées (doublons ignorés). */
export function inventoryDiff(
  expectedPieceIds: readonly string[],
  scannedPieceIds: readonly string[],
): InventoryDiff {
  const expected = [...new Set(expectedPieceIds)];
  const scanned = new Set(scannedPieceIds);
  const expectedSet = new Set(expected);
  return {
    found: expected.filter((id) => scanned.has(id)),
    missing: expected.filter((id) => !scanned.has(id)),
    unexpected: [...scanned].filter((id) => !expectedSet.has(id)),
  };
}

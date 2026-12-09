import { describe, expect, it } from 'vitest';
import { inventoryDiff } from '../src';

describe('inventaire par scan', () => {
  it('sépare trouvées, manquantes et inattendues', () => {
    expect(inventoryDiff(['p1', 'p2', 'p3'], ['p3', 'p9', 'p1'])).toEqual({
      found: ['p1', 'p3'],
      missing: ['p2'],
      unexpected: ['p9'],
    });
  });

  it('ignore les doublons de scan et de liste', () => {
    expect(inventoryDiff(['p1', 'p1', 'p2'], ['p1', 'p1', 'p8', 'p8'])).toEqual({
      found: ['p1'],
      missing: ['p2'],
      unexpected: ['p8'],
    });
  });

  it('gère les listes vides', () => {
    expect(inventoryDiff([], [])).toEqual({ found: [], missing: [], unexpected: [] });
    expect(inventoryDiff(['p1'], [])).toEqual({ found: [], missing: ['p1'], unexpected: [] });
  });
});

import type { ConsignedPiece, Consignment } from '../src';

export const piece = (n: number, pricePublicCents = 10_000, priceProCents = 5_000): ConsignedPiece => ({
  pieceId: `p${n}`,
  ref: `ATL-26-${String(n).padStart(4, '0')}`,
  pricePublicCents,
  priceProCents,
});

export function depot(over: Partial<Consignment> = {}): Consignment {
  return {
    id: 'c1',
    number: 'D-2026-001',
    shopId: 'shop-lune',
    locationId: 'loc-lune',
    startDate: '2026-09-01',
    dueDate: '2026-11-30',
    terms: { mode: 'commission', ratePct: 40 },
    status: 'active',
    pieces: [1, 2, 3].map((n) => ({ ...piece(n), addedAt: '2026-09-01', addendum: 0 })),
    ...over,
  };
}

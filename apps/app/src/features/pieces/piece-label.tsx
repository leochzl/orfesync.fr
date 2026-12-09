'use client';
import type { Piece } from '@orfesync/db-local';
import { QrCode } from '@/components/qr';
import { pieceQrPayload } from '@/lib/domain/pieces';
import { cn } from '@/lib/utils';

/** Prix court pour une étiquette : « 38 € », « 38,50 € ». */
export const labelPrice = (cents: number) => (cents % 100 === 0 ? `${cents / 100} €` : `${(cents / 100).toFixed(2).replace('.', ',')} €`);

export type LabelFormat = 'queue' | 'a4';

/**
 * Étiquette d'une pièce (docs/4_UI_UX.md §7) : QR `ofs:p:{ref}` + référence + prix public.
 * `queue` : « queue de rat » 22 × 10 mm (imprimante thermique) ; `a4` : case de planche autocollante 38,1 × 21,2 mm.
 * Dimensions en mm : la même étiquette sert à l'aperçu et à l'impression.
 */
export function PieceLabel({ piece, format, showPrice = true, className }: { piece: Pick<Piece, 'ref' | 'pricePublicCents' | 'label'>; format: LabelFormat; showPrice?: boolean; className?: string }) {
  if (format === 'queue') {
    return (
      <div className={cn('flex h-[10mm] w-[22mm] items-center gap-[0.8mm] overflow-hidden bg-white p-[0.6mm] text-black', className)}>
        <QrCode value={pieceQrPayload(piece.ref)} size="8.8mm" margin={0} level="L" />
        <div className="min-w-0 flex-1 font-mono leading-[1.05]">
          <p className="break-all text-[4.6pt] font-semibold">{piece.ref}</p>
          {showPrice && piece.pricePublicCents > 0 && <p className="mt-[0.4mm] text-[6pt] font-bold">{labelPrice(piece.pricePublicCents)}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className={cn('flex h-[21.2mm] w-[38.1mm] items-center gap-[1.5mm] overflow-hidden bg-white p-[1.5mm] text-black', className)}>
      <QrCode value={pieceQrPayload(piece.ref)} size="17mm" margin={0} level="M" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="line-clamp-2 text-[5.5pt]">{piece.label}</p>
        <p className="mt-[0.5mm] break-all font-mono text-[6.5pt] font-semibold">{piece.ref}</p>
        {showPrice && piece.pricePublicCents > 0 && <p className="mt-[0.5mm] font-mono text-[9pt] font-bold">{labelPrice(piece.pricePublicCents)}</p>}
      </div>
    </div>
  );
}

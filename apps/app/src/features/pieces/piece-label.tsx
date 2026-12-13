'use client';
import { createPortal } from 'react-dom';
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

export type LabelPiece = Pick<Piece, 'ref' | 'pricePublicCents' | 'label'>;

// Planche A4 de 65 étiquettes autocollantes 38,1 × 21,2 mm (5 × 13), format courant du commerce.
export const SHEET = { cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.65, gapX: 2.54, gapY: 0 };
export const PER_SHEET = SHEET.cols * SHEET.rows;

/** Planche A4 (aperçu à l'écran ou page imprimée). */
export function LabelSheet({ cells, showPrice, preview }: { cells: (LabelPiece | null)[]; showPrice: boolean; preview?: boolean }) {
  return (
    <div
      className={preview ? 'border bg-white shadow-sheet' : 'ofs-page'}
      style={{
        width: '210mm',
        height: '297mm',
        boxSizing: 'border-box',
        paddingTop: `${SHEET.top}mm`,
        paddingLeft: `${SHEET.left}mm`,
        display: 'grid',
        gridTemplateColumns: `repeat(${SHEET.cols}, ${SHEET.w}mm)`,
        gridAutoRows: `${SHEET.h}mm`,
        columnGap: `${SHEET.gapX}mm`,
        rowGap: `${SHEET.gapY}mm`,
        alignContent: 'start',
      }}
    >
      {cells.map((p, i) => (
        <div key={i} className={preview ? 'outline outline-1 -outline-offset-1 outline-foreground/10' : undefined}>
          {p && <PieceLabel piece={p} format="a4" showPrice={showPrice} />}
        </div>
      ))}
    </div>
  );
}

/** Contenu imprimé (portail sur `body`, masqué à l'écran) : une page par étiquette « queue de rat » ou par planche A4. */
export function LabelPrint({ format, labels, sheets, showPrice }: { format: LabelFormat; labels: readonly LabelPiece[]; sheets: (LabelPiece | null)[][]; showPrice: boolean }) {
  const pageCss = format === 'queue' ? '@page { size: 22mm 10mm; margin: 0; }' : '@page { size: A4 portrait; margin: 0; }';
  return createPortal(
    <div className="ofs-print">
      <style>{`
        @media screen { .ofs-print { display: none; } }
        @media print {
          ${pageCss}
          html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
          body > *:not(.ofs-print) { display: none !important; }
          .ofs-print { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .ofs-print .ofs-page { break-after: page; page-break-after: always; overflow: hidden; }
          .ofs-print .ofs-page:last-child { break-after: auto; page-break-after: auto; }
        }
      `}</style>
      {format === 'queue'
        ? labels.map((p, i) => <div key={i} className="ofs-page" style={{ width: '22mm', height: '10mm' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>)
        : sheets.map((cells, i) => <LabelSheet key={i} cells={cells} showPrice={showPrice} />)}
    </div>,
    document.body,
  );
}

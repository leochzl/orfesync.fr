'use client';
import { useMemo } from 'react';
import { create as createQr } from 'qrcode';

/**
 * QR code en SVG (net à l'impression, aucune requête réseau).
 * `size` : nombre (px) ou longueur CSS (« 8mm », « 100% »). `margin` : zone blanche en modules (0 sur une étiquette serrée).
 */
export function QrCode({
  value,
  size = 128,
  margin = 1,
  level = 'M',
  className,
  title,
}: {
  value: string;
  size?: number | string;
  margin?: number;
  level?: 'L' | 'M' | 'Q' | 'H';
  className?: string;
  title?: string;
}) {
  const qr = useMemo(() => {
    if (!value) return null;
    try {
      const { modules } = createQr(value, { errorCorrectionLevel: level });
      const n = modules.size;
      let d = '';
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!modules.get(r, c)) continue;
          // Regroupe les modules sombres consécutifs d'une ligne en un seul rectangle.
          let w = 1;
          while (c + w < n && modules.get(r, c + w)) w++;
          d += `M${c + margin} ${r + margin}h${w}v1h-${w}z`;
          c += w - 1;
        }
      }
      return { d, total: n + margin * 2 };
    } catch {
      return null;
    }
  }, [value, margin, level]);
  if (!qr) return null;
  return (
    <svg
      viewBox={`0 0 ${qr.total} ${qr.total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      role="img"
      aria-label={title ?? `QR code ${value}`}
      className={className}
    >
      <rect width={qr.total} height={qr.total} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
  );
}

import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };
const GARNET = '#8a2a35';
/** Polices lues sur disque (build) ; à l'exécution sur Workers le disque n'existe pas → police par défaut. */
const font = (f: string) => readFile(path.join(process.cwd(), 'assets', 'fonts', f)).catch(() => null);

/** Monogramme OrfèSync (anneau + pierre), en SVG pour Satori. */
export function Mark({ size, color = GARNET }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <circle cx="16" cy="19.5" r="9.5" stroke={color} strokeWidth="2" />
      <path d="M16 3L19.5 6.75L16 10.5L12.5 6.75Z" stroke={color} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** Carte de partage 1200×630 : fond blanc ligné, eyebrow mono, grand titre, pied grenat. */
export async function ogCard({ eyebrow, title, footer, badge, brand = 'OrfèSync', site = 'orfesync.fr' }: { eyebrow: string; title: string; footer: string; badge?: string; brand?: string; site?: string }) {
  const [sans, mono] = await Promise.all([font('Geist-Medium.ttf'), font('GeistMono-Regular.ttf')]);
  const size = title.length > 70 ? 58 : title.length > 45 ? 68 : 80;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#fdfbf8', position: 'relative', fontFamily: 'Geist' }}>
        {[100, 300, 500, 700, 900, 1100].map((x) => <div key={x} style={{ position: 'absolute', top: 0, bottom: 0, left: x, width: 1, background: '#f1e6e2' }} />)}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '64px 100px 0' }}>
          {badge
            ? <div style={{ width: 64, height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', background: GARNET, color: '#ffffff', fontSize: 26 }}>{badge}</div>
            : <Mark size={56} />}
          <span style={{ fontSize: 34, color: '#2a1418', letterSpacing: -1 }}>{brand}</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', padding: '0 100px' }}>
          <span style={{ fontFamily: 'GeistMono', fontSize: 24, color: GARNET, textTransform: 'uppercase', letterSpacing: 2 }}>{eyebrow}</span>
          <span style={{ marginTop: 22, fontSize: size, lineHeight: 1.05, color: '#2a1418', letterSpacing: -2.5 }}>{title}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 96, padding: '0 100px', background: GARNET, color: '#ffffff', fontFamily: 'GeistMono', fontSize: 22 }}>
          <span>{footer}</span>
          <span>{site}</span>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [...(sans ? [{ name: 'Geist', data: sans, weight: 500 as const, style: 'normal' as const }] : []), ...(mono ? [{ name: 'GeistMono', data: mono, weight: 400 as const, style: 'normal' as const }] : [])],
    },
  );
}

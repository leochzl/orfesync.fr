import { ImageResponse } from 'next/og';
import { Mark } from '@/og/card';

/** Logo carré en PNG (Organization.logo schema.org : Google n'accepte pas le SVG). */
export const dynamic = 'force-static';

export function GET() {
  return new ImageResponse(
    <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ffffff' }}><Mark size={400} /></div>,
    { width: 512, height: 512 },
  );
}

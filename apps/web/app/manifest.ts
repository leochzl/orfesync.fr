import type { MetadataRoute } from 'next';
import { SITE_DESCRIPTION, SITE_NAME } from '@/seo';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE_NAME} — logiciel d’atelier pour créateurs de bijoux`, short_name: SITE_NAME, description: SITE_DESCRIPTION, lang: 'fr', start_url: '/',
    display: 'browser', background_color: '#fdfbf8', theme_color: '#8a2a35',
    icons: [{ src: '/icon.svg', type: 'image/svg+xml', sizes: 'any' }, { src: '/logo-512.png', type: 'image/png', sizes: '512x512' }],
  };
}

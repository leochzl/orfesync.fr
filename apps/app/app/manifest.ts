import type { MetadataRoute } from 'next';
/**
 * Icônes de l'écran d'accueil : PNG opaques (dégradé grenat, anneau blanc, pierre or). iOS remplit la transparence en
 * noir, ignore le SVG et arrondit lui-même les angles ; Android découpe un cercle → la marque tient dans la zone sûre
 * (80 %) : même image en « maskable ». Source : public/icons/app-icon.svg (1024 px), rendue en 180 px
 * (app/apple-icon.png, lu par iOS), 192 et 512 px.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/aujourdhui',
    name: 'OrfèSync',
    short_name: 'OrfèSync',
    description: 'L’atelier du créateur de bijoux',
    start_url: '/aujourdhui',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    lang: 'fr',
    dir: 'ltr',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}

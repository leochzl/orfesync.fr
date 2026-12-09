import type { MetadataRoute } from 'next';
/**
 * Icônes de l'écran d'accueil : PNG opaques (fond grenat, marque blanche). iOS remplit la transparence en noir
 * et ignore le SVG ; Android découpe un cercle → la marque tient dans la zone sûre (80 %) : même image en « maskable ».
 * Source : public/icons/app-icon.svg (180 px → app/apple-icon.png, lu par iOS).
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
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}

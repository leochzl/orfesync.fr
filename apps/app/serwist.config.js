// Service worker (mode « configurator » : compatible Turbopack) — `next build && serwist build`
import { serwist } from '@serwist/next/config';

/**
 * Hors-ligne : pages prérendues (dont /~offline) + tout `public/` (dont les polices des PDF) sont précachés
 * automatiquement. NE PAS les redéclarer dans `additionalPrecacheEntries` : une même URL avec deux révisions
 * fait planter le service worker au démarrage (`add-to-cache-list-conflicting-entries`) → plus de hors-ligne.
 */
export default serwist({
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js',
  precachePrerendered: true,
  maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
});

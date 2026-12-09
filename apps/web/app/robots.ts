import type { MetadataRoute } from 'next';
import { abs, SITE_URL } from '@/seo';

export default function robots(): MetadataRoute.Robots {
  // Hors production (préproduction, previews) : rien n'est indexable.
  const prod = SITE_URL === 'https://orfesync.fr';
  return {
    rules: prod ? { userAgent: '*', allow: '/', disallow: ['/api/'] } : { userAgent: '*', disallow: '/' },
    sitemap: abs('/sitemap.xml'),
    host: SITE_URL,
  };
}

import type { MetadataRoute } from 'next';
import { allArticles, articlesIn, lastUpdate, usedCategories } from '@/content';
import { abs } from '@/seo';
import { allArticles as helpArticles, CHANGELOG } from '@orfesync/help';
import { FEATURE_PAGES, FEATURES_UPDATED } from '@/features';

/** Date de dernière modification des pages statiques du site (à mettre à jour lors d'une refonte de page). */
const SITE_UPDATED = '2026-12-15';

/** Les vitrines /a/{atelier} ne sont pas listées : elles sont publiées et retirées par chaque atelier. */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = [
    { url: abs('/'), lastModified: SITE_UPDATED, changeFrequency: 'weekly', priority: 1, images: [abs('/opengraph-image')] },
    { url: abs('/fonctionnalites'), lastModified: FEATURES_UPDATED, changeFrequency: 'monthly', priority: 0.9 },
    { url: abs('/catalogue-de-depot'), lastModified: SITE_UPDATED, changeFrequency: 'monthly', priority: 0.8, images: [abs('/demo/lien-d-or-1.webp'), abs('/demo/lagon-1.webp')] },
    { url: abs('/logiciel-gestion-atelier-bijoux'), lastModified: SITE_UPDATED, changeFrequency: 'monthly', priority: 0.9 },
    ...['/vos-donnees', '/tarifs', '/site-internet', '/boutiques', '/contact'].map((p) => ({ url: abs(p), lastModified: SITE_UPDATED, changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...FEATURE_PAGES.map((f) => ({ url: abs(`/fonctionnalites/${f.slug}`), lastModified: FEATURES_UPDATED, changeFrequency: 'monthly' as const, priority: 0.8 })),
    { url: abs('/ressources'), lastModified: lastUpdate(), changeFrequency: 'weekly', priority: 0.7 },
    ...usedCategories().map((c) => ({ url: abs(`/ressources/categorie/${c.slug}`), lastModified: articlesIn(c).reduce((m, a) => (a.updated > m ? a.updated : m), '2026-01-01'), changeFrequency: 'weekly' as const, priority: 0.5 })),
    ...['/cgu', '/cgv', '/confidentialite', '/mentions-legales'].map((p) => ({ url: abs(p), lastModified: SITE_UPDATED, changeFrequency: 'yearly' as const, priority: 0.2 })),
  ];
  const articles: MetadataRoute.Sitemap = allArticles().map((a) => ({ url: abs(`/ressources/${a.slug}`), lastModified: a.updated, changeFrequency: 'monthly', priority: 0.7, images: [abs(`/ressources/${a.slug}/og.png`)] }));
  const help: MetadataRoute.Sitemap = [
    { url: abs('/aide'), lastModified: CHANGELOG[0]?.date ?? SITE_UPDATED, changeFrequency: 'weekly', priority: 0.6 },
    { url: abs('/aide/nouveautes'), lastModified: CHANGELOG[0]?.date ?? SITE_UPDATED, changeFrequency: 'weekly', priority: 0.4 },
    ...helpArticles().map((a) => ({ url: abs(`/aide/${a.slug}`), lastModified: a.updated, changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
  return [...pages, ...articles, ...help];
}

import type { MetadataRoute } from 'next';
import { allArticles, lastUpdate } from '@/content';
import { abs } from '@/seo';
import { allArticles as helpArticles, CHANGELOG } from '@orfesync/help';
import { FEATURE_PAGES, FEATURES_UPDATED } from '@/features';

/** Date de dernière modification des pages statiques du site (à mettre à jour lors d'une refonte de page). */
const SITE_UPDATED = '2026-12-10';

/** Les vitrines /a/{atelier} ne sont pas listées : elles sont publiées et retirées par chaque atelier. */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = [
    { url: abs('/'), lastModified: SITE_UPDATED, changeFrequency: 'weekly', priority: 1, images: [abs('/opengraph-image')] },
    { url: abs('/fonctionnalites'), lastModified: FEATURES_UPDATED, changeFrequency: 'monthly', priority: 0.9 },
    ...['/vos-donnees', '/tarifs', '/boutiques', '/contact'].map((p) => ({ url: abs(p), lastModified: SITE_UPDATED, changeFrequency: 'monthly' as const, priority: 0.8 })),
    ...FEATURE_PAGES.map((f) => ({ url: abs(`/fonctionnalites/${f.slug}`), lastModified: FEATURES_UPDATED, changeFrequency: 'monthly' as const, priority: 0.8 })),
    { url: abs('/blog'), lastModified: lastUpdate(), changeFrequency: 'weekly', priority: 0.6 },
    ...['/cgu', '/cgv', '/confidentialite', '/mentions-legales'].map((p) => ({ url: abs(p), lastModified: SITE_UPDATED, changeFrequency: 'yearly' as const, priority: 0.2 })),
  ];
  const articles: MetadataRoute.Sitemap = allArticles().map((a) => ({ url: abs(`/blog/${a.slug}`), lastModified: a.updated, changeFrequency: 'monthly', priority: 0.6 }));
  const help: MetadataRoute.Sitemap = [
    { url: abs('/aide'), lastModified: CHANGELOG[0]?.date ?? SITE_UPDATED, changeFrequency: 'weekly', priority: 0.6 },
    { url: abs('/aide/nouveautes'), lastModified: CHANGELOG[0]?.date ?? SITE_UPDATED, changeFrequency: 'weekly', priority: 0.4 },
    ...helpArticles().map((a) => ({ url: abs(`/aide/${a.slug}`), lastModified: a.updated, changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
  return [...pages, ...articles, ...help];
}

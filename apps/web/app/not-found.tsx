import type { Metadata } from 'next';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { NotFoundContent } from '@/components/not-found-content';

export const metadata: Metadata = { title: 'Page introuvable', robots: { index: false, follow: true } };

/** 404 globale (URL inconnue) : hors du groupe (site), d'où l'en-tête et le pied ajoutés ici. */
export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main><NotFoundContent /></main>
      <SiteFooter />
    </>
  );
}

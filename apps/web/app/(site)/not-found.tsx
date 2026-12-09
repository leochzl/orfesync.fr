import type { Metadata } from 'next';
import { NotFoundContent } from '@/components/not-found-content';

export const metadata: Metadata = { title: 'Page introuvable', robots: { index: false, follow: true } };

/** 404 déclenchée par notFound() dans les pages du site (déjà dans le layout avec en-tête/pied). */
export default function NotFound() {
  return <NotFoundContent />;
}

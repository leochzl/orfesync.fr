import { allArticles, frDate, getArticle } from '@/content';
import { ogCard } from '@/og/card';

/** Image de partage de l'article, à URL stable (/ressources/<slug>/og.png) pour Open Graph et le JSON-LD. */
export const dynamic = 'force-static';
export const dynamicParams = false;
export const generateStaticParams = () => allArticles().map((a) => ({ slug: a.slug }));

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) return new Response('Not found', { status: 404 });
  return ogCard({ eyebrow: a.category.name, title: a.title, footer: `Ressources · mis à jour le ${frDate(a.updated)}` });
}

'use client';
import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Clock } from 'lucide-react';
import { getCategory, renderArticle, type HelpArticle } from '@orfesync/help';
import { cn } from '@/lib/utils';

export const articleHref = (slug: string) => `/aide/lire?a=${encodeURIComponent(slug)}`;

/**
 * Corps d'un article d'aide. Les liens `aide:` ouvrent l'article (dans le panneau si `onOpenArticle` est fourni) ;
 * les liens internes de l'app (`/agenda`…) naviguent sans recharger.
 */
export function ArticleBody({ article, onOpenArticle, className }: { article: HelpArticle; onOpenArticle?: (slug: string) => void; className?: string }) {
  const router = useRouter();
  const html = useMemo(() => renderArticle(article.body, articleHref), [article.body]);
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a || e.metaKey || e.ctrlKey) return;
    const slug = a.getAttribute('data-help-link');
    const href = a.getAttribute('href') ?? '';
    if (slug && onOpenArticle) { e.preventDefault(); onOpenArticle(slug); return; }
    if (href.startsWith('/')) { e.preventDefault(); router.push(href); }
  };
  // Contenu rédigé par l'équipe (package @orfesync/help), jamais par un utilisateur.
  return <div className={cn('help-prose', className)} onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function ArticleMeta({ article }: { article: HelpArticle }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11.5px] text-muted-foreground">
      <span>{getCategory(article.category).title}</span>
      <span aria-hidden>·</span>
      <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {article.minutes} min</span>
    </p>
  );
}

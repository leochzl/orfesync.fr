'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, MessageCircle } from 'lucide-react';
import { getArticle, getCategory, neighbours, tableOfContents } from '@orfesync/help';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArticleBody, ArticleMeta, articleHref } from '@/features/help/article-view';
import { useContact } from '@/features/help/support-store';

function Article() {
  const slug = useSearchParams().get('a') ?? '';
  const a = getArticle(slug);
  const show = useContact((s) => s.show);
  if (!a) {
    return (
      <div className="mx-auto max-w-[760px] py-10 text-center">
        <p className="text-[15px]">Ce guide n’existe pas ou a été déplacé.</p>
        <Button className="mt-4" variant="outline" asChild><Link href="/aide"><ArrowLeft /> Centre d’aide</Link></Button>
      </div>
    );
  }
  const { prev, next } = neighbours(a.slug);
  const toc = tableOfContents(a.body);
  return (
    <div className="mx-auto max-w-[760px]">
      <nav className="mb-5 flex flex-wrap items-center gap-1.5 text-[13px] text-muted-foreground">
        <Link href="/aide" className="inline-flex min-h-10 items-center gap-1.5 hover:text-foreground"><ArrowLeft className="size-4" /> Aide & contact</Link>
        <span aria-hidden>/</span><span>{getCategory(a.category).title}</span>
      </nav>
      <h1 className="display text-[30px] sm:text-[38px]">{a.title}</h1>
      <p className="mt-2 text-[15px] text-muted-foreground">{a.summary}</p>
      <div className="mt-3"><ArticleMeta article={a} /></div>
      {toc.length >= 3 && (
        <Card className="mt-6 px-5 py-4">
          <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">Dans ce guide</p>
          <ol className="list-decimal space-y-1 pl-5 text-[13.5px]">{toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="hover:text-lav-700">{h.text}</a></li>)}</ol>
        </Card>
      )}
      <ArticleBody article={a} className="mt-8" />

      <Card className="mt-10 flex flex-wrap items-center justify-between gap-3 p-5">
        <div><p className="font-medium">Ce guide vous a-t-il aidé ?</p><p className="text-[13px] text-muted-foreground">S’il manque quelque chose, dites-le-nous : on complète les guides avec vos questions.</p></div>
        <Button variant="outline" onClick={() => show('question')}><MessageCircle /> Poser une question</Button>
      </Card>

      {(prev || next) && (
        <nav aria-label="Guides précédent et suivant" className="mt-6 grid gap-px border bg-border sm:grid-cols-2">
          {prev ? <Link href={articleHref(prev.slug)} className="bg-surface p-5 hover:bg-lav-50"><span className="font-mono text-[11.5px] text-muted-foreground">← Précédent</span><span className="mt-1 block font-medium">{prev.title}</span></Link> : <span className="bg-surface" />}
          {next ? <Link href={articleHref(next.slug)} className="bg-surface p-5 text-right hover:bg-lav-50"><span className="font-mono text-[11.5px] text-muted-foreground">Suivant →</span><span className="mt-1 flex items-center justify-end gap-1.5 font-medium">{next.title} <ArrowRight className="size-4" /></span></Link> : <span className="bg-surface" />}
        </nav>
      )}
    </div>
  );
}

export default function Page() { return <Suspense><Article /></Suspense>; }

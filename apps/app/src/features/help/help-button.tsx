'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, MessageCircle, Search, Sparkles } from 'lucide-react';
import { CHANGELOG, articlesForPath, getArticle, searchArticles } from '@orfesync/help';
import { useAccount } from '@/lib/account';
import { Dialog } from '@/components/ui/overlay';
import { SheetContent } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { ArticleBody, ArticleMeta, articleHref } from './article-view';
import { screenLabel } from './contact-dialog';
import { changelogSeen, useContact, useSupport } from './support-store';

/** Demandes avec réponse non lue + nouveautés pas encore vues : pastille du bouton « ? » et du menu. */
export function useHelpBadge() {
  const unread = useSupport((s) => s.tickets.filter((t) => t.unread).length);
  const path = usePathname();
  const [newsUnseen, setNewsUnseen] = useState(false);
  useEffect(() => setNewsUnseen(changelogSeen() < (CHANGELOG[0]?.date ?? '')), [path]);
  return { unread, newsUnseen };
}

/** Charge mes demandes au démarrage puis toutes les 10 min (en ligne seulement). */
export function SupportPoller() {
  const authed = useAccount((s) => s.status === 'authenticated' && !s.offline);
  const load = useSupport((s) => s.load);
  useEffect(() => {
    if (!authed) return;
    void load();
    const iv = setInterval(() => void load(), 10 * 60_000);
    return () => clearInterval(iv);
  }, [authed, load]);
  return null;
}

/**
 * Bouton « ? » de l'en-tête (docs/16_AIDE_SUPPORT.md §3) : les guides de l'écran affiché, lisibles sans quitter l'écran,
 * plus la recherche et le contact. Fonctionne hors ligne (articles embarqués dans l'app).
 */
export function HelpButton({ className }: { className?: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const showContact = useContact((s) => s.show);
  const { unread, newsUnseen } = useHelpBadge();
  const forScreen = useMemo(() => articlesForPath(path), [path]);
  const results = useMemo(() => searchArticles(q, 8), [q]);
  const article = slug ? getArticle(slug) : undefined;

  useEffect(() => { if (!open) { setSlug(null); setQ(''); } }, [open]);
  useEffect(() => setOpen(false), [path]);

  const list = q.trim() ? results : forScreen;
  // Sur « Aide & contact », on est déjà dans l'aide : pas de bloc « Guides pour cet écran » (la recherche reste).
  const onHelpScreen = path === '/aide' || path.startsWith('/aide/');
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn('relative grid place-items-center border border-foreground/15 bg-surface text-muted-foreground shadow-btn transition-colors hover:border-foreground/30 hover:text-foreground', className)}
        aria-label="Aide sur cet écran"
        title="Aide sur cet écran"
      >
        <CircleHelp className="size-4" />
        {(unread > 0 || newsUnseen) && <span className={cn('absolute -right-1 -top-1 size-2.5 rounded-full ring-2 ring-white', unread ? 'bg-danger' : 'bg-lav-600')} />}
      </button>
      <SheetContent title={article ? article.title : 'Aide'} description={article ? undefined : `Sur l’écran « ${screenLabel(path)} »`}>
        {article ? (
          <div>
            <button type="button" onClick={() => setSlug(null)} className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Retour</button>
            <ArticleMeta article={article} />
            <p className="mt-2 text-[14px] text-muted-foreground">{article.summary}</p>
            <ArticleBody article={article} onOpenArticle={setSlug} className="mt-5" />
            <div className="mt-8 flex flex-wrap gap-2 border-t pt-5">
              <Button variant="outline" size="sm" asChild><Link href={articleHref(article.slug)}><BookOpen /> Ouvrir en grand</Link></Button>
              <Button variant="outline" size="sm" onClick={() => { setOpen(false); showContact('question'); }}><MessageCircle /> Ça ne répond pas à ma question</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher dans l’aide (ex. : dépôt, livre de police, étiquettes)" className="pl-9" autoFocus />
            </div>
            {(q.trim() || !onHelpScreen) && <section>
              <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{q.trim() ? `${list.length} résultat${list.length > 1 ? 's' : ''}` : 'Guides pour cet écran'}</p>
              {list.length ? (
                <ul className="divide-y border">
                  {list.map((a) => (
                    <li key={a.slug}>
                      <button type="button" onClick={() => setSlug(a.slug)} className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-lav-50/70">
                        <BookOpen className="mt-0.5 size-4 shrink-0 text-lav-600" />
                        <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">{a.title}</span><span className="block text-[12.5px] text-muted-foreground">{a.summary}</span></span>
                        <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="border border-dashed px-4 py-5 text-[13px] text-muted-foreground">{q.trim() ? 'Aucun guide ne correspond. Écrivez-nous, on vous répond.' : 'Pas encore de guide pour cet écran. Parcourez le centre d’aide ou écrivez-nous.'}</p>
              )}
            </section>}
            <section className="grid gap-2 sm:grid-cols-2">
              <Link href="/aide" className="flex items-center gap-3 border px-4 py-3 hover:bg-lav-50/70"><BookOpen className="size-4 text-lav-600" /><span className="text-[13.5px] font-medium">Tout le centre d’aide</span></Link>
              <button type="button" onClick={() => { setOpen(false); showContact(); }} className="flex items-center gap-3 border px-4 py-3 text-left hover:bg-lav-50/70"><MessageCircle className="size-4 text-lav-600" /><span className="text-[13.5px] font-medium">Écrire à l’équipe</span></button>
              <Link href="/aide/demandes" className="flex items-center gap-3 border px-4 py-3 hover:bg-lav-50/70">
                <MessageCircle className="size-4 text-lav-600" /><span className="flex-1 text-[13.5px] font-medium">Mes demandes</span>
                {unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white">{unread}</span>}
              </Link>
              <Link href="/aide#nouveautes" className="flex items-center gap-3 border px-4 py-3 hover:bg-lav-50/70">
                <Sparkles className="size-4 text-lav-600" /><span className="flex-1 text-[13.5px] font-medium">Nouveautés</span>
                {newsUnseen && <span className="size-2 rounded-full bg-lav-600" />}
              </Link>
            </section>
          </div>
        )}
      </SheetContent>
    </Dialog>
  );
}

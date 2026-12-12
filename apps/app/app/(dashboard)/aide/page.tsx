'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight, BookOpen, Map as MapIcon, Bug, Building2, Calculator, CalendarDays, FileText, Hammer, HelpCircle, Keyboard, ListChecks, Lightbulb, Mail, MessageCircle, Rocket, ShieldCheck, Sparkles, Tags, UserCog, Users, Wallet,
} from 'lucide-react';
import { CATEGORIES, CHANGELOG, articlesIn, searchArticles } from '@orfesync/help';
import { Card, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SearchInput } from '@/components/ui/search-input';
import { articleHref } from '@/features/help/article-view';
import { markChangelogSeen, useContact, useSupport } from '@/features/help/support-store';
import { useRouter } from 'next/navigation';

const ICONS: Record<string, typeof Rocket> = { Rocket, ListChecks, ShieldCheck, CalendarDays, Users, FileText, Wallet, Calculator, Building2, UserCog, Hammer, Tags };
const frDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Centre d'aide (docs/16_AIDE_SUPPORT.md §2) : guides par tâche, contact, nouveautés. Disponible hors ligne. */
export default function HelpCenter() {
  const [q, setQ] = useState('');
  const results = useMemo(() => searchArticles(q), [q]);
  const show = useContact((s) => s.show);
  const router = useRouter();
  const tickets = useSupport((s) => s.tickets);
  const open = tickets.filter((t) => t.status !== 'resolved').length;
  const unread = tickets.filter((t) => t.unread).length;
  useEffect(() => { if (CHANGELOG[0]) markChangelogSeen(CHANGELOG[0].date); }, []);

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Aide & contact" description="Des guides pas à pas pour chaque partie d’OrfèSync, et une équipe qui vous répond." />

      {/* Même champ que les listes : « / » y met le curseur, Échap vide. */}
      <SearchInput value={q} onChange={setQ} placeholder="Que voulez-vous faire ? (ex. : acheter des vieux bijoux, préparer un dépôt)…" className="mb-8 [&_input]:h-12 [&_input]:text-[15px]" />

      {q.trim() ? (
        <Card className="mb-10">
          <p className="border-b px-5 py-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">{results.length} guide{results.length > 1 ? 's' : ''}</p>
          {results.length ? (
            <ul className="divide-y">
              {results.map((a) => (
                <li key={a.slug}>
                  <Link href={articleHref(a.slug)} className="flex items-start gap-3 px-5 py-3.5 hover:bg-lav-50/70">
                    <BookOpen className="mt-0.5 size-4 shrink-0 text-lav-600" />
                    <span className="min-w-0 flex-1"><span className="block font-medium">{a.title}</span><span className="block text-[13px] text-muted-foreground">{a.summary}</span></span>
                    <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-8 text-center">
              <p className="text-[14px]">Aucun guide ne correspond à « {q} ».</p>
              <Button className="mt-4" variant="outline" onClick={() => show('question')}><MessageCircle /> Poser la question à l’équipe</Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="mb-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map((c) => {
            const list = articlesIn(c.id);
            if (!list.length) return null;
            const I = ICONS[c.icon] ?? BookOpen;
            return (
              <Card key={c.id} className="flex flex-col p-5">
                <div className="mb-3 flex items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center border border-lav-200 bg-lav-50 text-lav-600"><I className="size-4.5" /></span>
                  <div><h2 className="text-[15.5px] font-semibold">{c.title}</h2><p className="text-[12.5px] text-muted-foreground">{c.description}</p></div>
                </div>
                <ul className="-mx-2">
                  {list.map((a) => (
                    <li key={a.slug}><Link href={articleHref(a.slug)} className="flex min-h-9 items-center gap-2 px-2 py-1.5 text-[13.5px] hover:bg-lav-50/70 hover:text-lav-800"><span className="flex-1">{a.title}</span><ArrowRight className="size-3.5 shrink-0 text-muted-foreground" /></Link></li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mb-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-[17px] font-semibold">Besoin d’un coup de main ?</h2>
          <p className="mt-1 text-[13.5px] text-muted-foreground">Une vraie personne vous répond, en général sous 1 jour ouvré. La réponse arrive ici et par e-mail.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <Button variant="outline" className="h-auto justify-start py-3" onClick={() => show('bug')}><Bug /> Signaler un problème</Button>
            <Button variant="outline" className="h-auto justify-start py-3" onClick={() => show('question')}><HelpCircle /> Poser une question</Button>
            <Button variant="outline" className="h-auto justify-start py-3" onClick={() => show('idea')}><Lightbulb /> Proposer une idée</Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-4 text-[13px]">
            <Link href="/aide/demandes" className="inline-flex min-h-10 items-center gap-2 font-medium text-primary-strong">
              <MessageCircle className="size-4" /> Mes demandes{tickets.length > 0 && ` (${open} en cours)`}
              {unread > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white">{unread}</span>}
            </Link>
            <a href="mailto:contact@orfesync.fr" className="inline-flex min-h-10 items-center gap-2 text-muted-foreground hover:text-foreground"><Mail className="size-4" /> contact@orfesync.fr</a>
          </div>
        </Card>
        <Card className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold"><Keyboard className="size-4.5 text-lav-600" /> Gagner du temps</h2>
          <ul className="mt-3 space-y-2.5 text-[13.5px]">
            <li className="flex items-start gap-3"><kbd className="kbd shrink-0">⌘ K</kbd><span>Rechercher une pièce, une cliente, une facture, une action (« dépense », « étiquettes ») ou un réglage (« SIRET », « Drive ») ; Ctrl K sur PC.</span></li>
            <li className="flex items-start gap-3"><kbd className="kbd shrink-0">/</kbd><span>Sur une liste : met le curseur dans la recherche. Échap la vide.</span></li>
            <li className="flex items-start gap-3"><span className="kbd shrink-0">?</span><span>En haut de chaque écran : les guides utiles à cet écran.</span></li>
            <li className="flex items-start gap-3"><span className="kbd shrink-0">+</span><span>Le bouton <strong>Nouveau</strong> crée un achat, un lot, une facture, un dépôt ou une commande depuis n’importe où.</span></li>
          </ul>
        </Card>
      </div>

      <section id="nouveautes" className="scroll-mt-24">
        <h2 className="mb-4 flex items-center gap-2 text-[20px] font-semibold"><Sparkles className="size-5 text-lav-600" /> Nouveautés</h2>
        <ol className="space-y-3">
          {CHANGELOG.map((e) => (
            <li key={`${e.date}-${e.title}`}>
              <Card className="p-5">
                <p className="font-mono text-[11.5px] text-muted-foreground">{frDate(e.date)}</p>
                <h3 className="mt-1 text-[15.5px] font-semibold">{e.title}</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] text-foreground/85">{e.items.map((i) => <li key={i}>{i}</li>)}</ul>
                {e.article && <Link href={articleHref(e.article)} className="mt-2 inline-flex min-h-10 items-center text-[13px] font-medium text-primary-strong">Lire le guide →</Link>}
              </Card>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

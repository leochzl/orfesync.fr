'use client';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Bug, HelpCircle, Lightbulb, Loader2, Send, ShieldAlert } from 'lucide-react';
import { SUPPORT_KINDS, SUPPORT_LIMITS, type SupportKind } from '@orfesync/db-server/support';
import { searchArticles } from '@orfesync/help';
import { useTable } from '@/lib/hooks';
import { useSync } from '@/lib/sync/client';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent } from '@/components/ui/overlay';
import { cn } from '@/lib/utils';
import { useContact, useSupport } from './support-store';
import { articleHref } from './article-view';

const ICONS: Record<SupportKind, typeof Bug> = { bug: Bug, question: HelpCircle, idea: Lightbulb };
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const SCREEN_LABEL: [string, string][] = [
  ['/aujourdhui', 'Ma journée'], ['/matieres', 'Matières'], ['/achats', 'Achats & récupérations'], ['/fontes', 'Fontes'], ['/fabrication', 'Fabrication'],
  ['/modeles', 'Modèles'], ['/pieces', 'Pièces & stock'], ['/scanner', 'Scanner'], ['/commandes', 'Commandes'], ['/clients', 'Clients'], ['/confies', 'Confiés'],
  ['/salons', 'Salons'], ['/factures', 'Factures'], ['/registres', 'Registres'], ['/compta', 'Ma compta'], ['/vitrine', 'Ma vitrine'], ['/reglages', 'Réglages'],
  ['/bienvenue', 'Configuration guidée'], ['/aide', 'Aide & contact'],
];
export const screenLabel = (path: string) => SCREEN_LABEL.find(([p]) => path === p || path.startsWith(p))?.[1] ?? path;

/**
 * Noms de clients repérés dans le texte, vérifiés ICI sur l'appareil : on prévient avant l'envoi pour qu'aucune donnée
 * personnelle d'une cliente n'arrive chez nous par mégarde.
 */
function useClientNames(text: string) {
  const clients = useTable('clients');
  return useMemo(() => {
    const t = ` ${norm(text).replace(/[^a-z0-9]+/g, ' ')} `;
    if (t.trim().length < 3) return [];
    const found = new Set<string>();
    for (const c of clients) {
      if (c.kind === 'b2b') continue;
      for (const n of [c.name, `${c.firstName ?? ''} ${c.name}`]) {
        const k = norm(n ?? '').replace(/[^a-z0-9]+/g, ' ').trim();
        if (k.length >= 3 && t.includes(` ${k} `)) found.add(c.name);
      }
    }
    return [...found].slice(0, 3);
  }, [text, clients]);
}

/** Contexte technique joint (sur accord) : rien qui touche aux données de l'atelier. Affiché tel quel avant l'envoi. */
function useTechContext() {
  const path = usePathname();
  const sync = useSync();
  return useMemo(() => {
    if (typeof window === 'undefined') return {};
    return {
      appVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev',
      screen: path,
      userAgent: navigator.userAgent,
      platform: (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform,
      language: navigator.language,
      viewport: `${window.innerWidth}×${window.innerHeight}`,
      online: navigator.onLine,
      standalone: window.matchMedia('(display-mode: standalone)').matches,
      storage: sync.mode,
      lastBackupAt: sync.lastSyncAt ?? sync.lastExportAt ?? null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }, [path, sync.mode, sync.lastSyncAt, sync.lastExportAt]);
}

export function ContactDialog() {
  const { open, kind: initialKind, hide } = useContact();
  const create = useSupport((s) => s.create);
  const router = useRouter();
  const path = usePathname();
  const [kind, setKind] = useState<SupportKind>('question');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [withContext, setWithContext] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmNames, setConfirmNames] = useState(false);
  const context = useTechContext();
  const names = useClientNames(`${subject} ${body}`);
  const suggestions = useMemo(() => (kind === 'question' && subject.trim().length > 3 ? searchArticles(subject, 3) : []), [kind, subject]);

  useEffect(() => {
    if (open) { setKind(initialKind ?? 'question'); setError(undefined); setConfirmNames(false); }
  }, [open, initialKind]);
  useEffect(() => setConfirmNames(false), [names.join()]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (names.length && !confirmNames) { setConfirmNames(true); return; }
    setSending(true);
    setError(undefined);
    const r = await create({ kind, subject, body, context: withContext ? context : { screen: path } });
    setSending(false);
    if (!r.ok) { setError(r.error); return; }
    toast.success(`Demande n° ${r.number} envoyée`, { description: 'Nous vous répondons ici, dans Aide & contact, et par e-mail.' });
    setSubject(''); setBody('');
    hide();
  };

  const placeholder = kind === 'bug'
    ? 'Ce que vous faisiez, ce qui s’est passé, ce que vous attendiez. Ex. : « J’ai cliqué sur Émettre la facture, rien ne s’est passé. »'
    : kind === 'idea' ? 'Ce qui vous ferait gagner du temps, et dans quelle situation.' : 'Ce que vous cherchez à faire.';

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : hide())}>
      <DialogContent title="Écrire à l’équipe OrfèSync" description="Une vraie personne vous répond, en général sous 1 jour ouvré." wide>
        <form onSubmit={send} className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Type de demande">
            {(Object.keys(SUPPORT_KINDS) as SupportKind[]).map((k) => {
              const I = ICONS[k];
              return (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                  className={cn('flex items-start gap-2.5 border p-3 text-left transition-colors hover:border-lav-400', kind === k ? 'border-lav-600 bg-lav-50' : 'bg-surface')}>
                  <I className={cn('mt-0.5 size-4 shrink-0', kind === k ? 'text-lav-600' : 'text-muted-foreground')} />
                  <span><span className="block text-[13.5px] font-medium">{SUPPORT_KINDS[k].label}</span><span className="block text-[12px] text-muted-foreground">{SUPPORT_KINDS[k].hint}</span></span>
                </button>
              );
            })}
          </div>

          <div className="flex gap-2.5 border border-warning/40 bg-warning-soft px-3 py-2.5 text-[12.5px]">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <p><strong>Évitez les informations personnelles sur vos clientes</strong> (nom, adresse, téléphone). Décrivez la situation avec des mots neutres : « une cliente », « une facture de mardi ».</p>
          </div>

          <Field label="En une phrase">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={SUPPORT_LIMITS.subject} required minLength={3} placeholder={kind === 'bug' ? 'La facture ne s’émet pas' : kind === 'idea' ? 'Pouvoir dupliquer un lot de fabrication' : 'Comment déclarer une vente en boutique ?'} />
          </Field>
          {suggestions.length > 0 && (
            <div className="border border-lav-200 bg-lav-50/60 px-3 py-2.5 text-[13px]">
              <p className="mb-1 text-[12px] text-muted-foreground">Ces guides répondent peut-être à votre question :</p>
              <ul className="space-y-0.5">
                {suggestions.map((a) => <li key={a.slug}><button type="button" className="text-left font-medium text-primary-strong hover:underline" onClick={() => { hide(); router.push(articleHref(a.slug)); }}>{a.title} →</button></li>)}
              </ul>
            </div>
          )}
          <Field label="Les détails">
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={SUPPORT_LIMITS.body} required minLength={5} rows={6} placeholder={placeholder} />
          </Field>

          {names.length > 0 && (
            <div className="flex gap-2.5 border border-danger/40 bg-danger/5 px-3 py-2.5 text-[12.5px]" role="alert">
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" />
              <p>Votre message contient {names.length > 1 ? 'des noms' : 'un nom'} de votre clientèle : <strong>{names.join(', ')}</strong>. Retirez-{names.length > 1 ? 'les' : 'le'} avant d’envoyer.{confirmNames && ' S’il s’agit d’autre chose qu’une cliente, cliquez à nouveau sur Envoyer.'}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Checkbox checked={withContext} onChange={(e) => setWithContext(e.target.checked)} label={<span className="text-[13px]">Joindre des informations techniques pour nous aider à comprendre</span>} />
            <details className="pl-6 text-[12px] text-muted-foreground">
              <summary className="cursor-pointer">Voir exactement ce qui est envoyé</summary>
              <ul className="mt-1.5 space-y-0.5 font-mono text-[11.5px]">
                <li>Écran : {screenLabel(path)} ({path})</li>
                {withContext && Object.entries(context).filter(([k]) => k !== 'screen').map(([k, v]) => <li key={k} className="break-all">{k} : {String(v)}</li>)}
              </ul>
              <p className="mt-1.5">Aucune donnée de votre atelier (stock, clients, factures) n’est jointe.</p>
            </details>
          </div>

          {error && <p className="text-[13px] text-danger" role="alert">{error}</p>}
          <div data-slot="dialog-footer" className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={hide}>Annuler</Button>
            <Button disabled={sending}>{sending ? <Loader2 className="animate-spin" /> : <Send />} {names.length && confirmNames ? 'Envoyer quand même' : 'Envoyer'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

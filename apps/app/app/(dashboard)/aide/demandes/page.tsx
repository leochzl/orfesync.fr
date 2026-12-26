'use client';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Loader2, MessageCircle, Plus, Send } from 'lucide-react';
import { SUPPORT_KINDS, SUPPORT_STATUS } from '@orfesync/db-server/support';
import { useAccount } from '@/lib/account';
import { Badge, Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useContact, useSupport, type SupportTicket } from '@/features/help/support-store';

const TONE = { new: 'primary', open: 'warning', answered: 'success', resolved: 'neutral' } as const;
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Thread({ t }: { t: SupportTicket }) {
  const { reply, markRead, resolve } = useSupport();
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => { void markRead(t.id); }, [t.id, markRead]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    const r = await reply(t.id, body);
    setSending(false);
    if (!r.ok) return toast.error(r.error);
    setBody('');
    toast.success('Message envoyé');
  };
  return (
    <div className="mx-auto max-w-[760px]">
      <Link href="/aide/demandes" className="mb-4 inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Mes demandes</Link>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Badge tone={TONE[t.status]}>{SUPPORT_STATUS[t.status].label}</Badge>
        <Badge>{SUPPORT_KINDS[t.kind].short}</Badge>
        <span className="font-mono text-[12px] text-muted-foreground">n° {t.number}</span>
      </div>
      <h1 className="display text-[26px] sm:text-[30px]">{t.subject}</h1>
      <ol className="mt-6 space-y-3">
        {t.messages.map((m) => (
          <li key={m.id} className={cn('border p-4', m.author === 'admin' ? 'mr-6 border-lav-200 bg-lav-50' : 'ml-6 bg-surface')}>
            <p className="mb-1.5 text-[12px] text-muted-foreground">{m.author === 'admin' ? 'L’équipe OrfèSync' : 'Vous'} · {when(m.createdAt)}</p>
            <p className="whitespace-pre-wrap text-[14px] leading-relaxed">{m.body}</p>
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="mt-6 space-y-2">
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} required minLength={2} placeholder={t.status === 'resolved' ? 'Le problème revient ? Écrivez ici, la demande sera rouverte.' : 'Ajouter une précision…'} />
        <div className="flex flex-wrap justify-end gap-2">
          {t.status !== 'resolved' && <Button type="button" variant="outline" onClick={() => resolve(t.id).then(() => toast.success('Demande marquée comme résolue'))}><CheckCircle2 /> C’est résolu</Button>}
          <Button disabled={sending}>{sending ? <Loader2 className="animate-spin" /> : <Send />} Envoyer</Button>
        </div>
      </form>
    </div>
  );
}

function Requests() {
  const id = useSearchParams().get('id');
  const router = useRouter();
  const { tickets, loaded, load } = useSupport();
  const offline = useAccount((s) => s.offline);
  const show = useContact((s) => s.show);
  useEffect(() => { void load(); }, [load]);
  const t = id ? tickets.find((x) => x.id === id) : undefined;
  if (id && t) return <Thread t={t} />;
  if (id && !loaded && !offline) return <div className="grid place-items-center py-16 text-muted-foreground"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-[900px]">
      <Link href="/aide" className="mb-2 inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Aide & contact</Link>
      <PageHeader title="Mes demandes" description="Vos échanges avec l’équipe OrfèSync. Vous recevez aussi un e-mail à chaque réponse." actions={<Button onClick={() => show()}><Plus /> Nouvelle demande</Button>} />
      {offline && <p className="mb-4 border border-warning/40 bg-warning-soft px-4 py-2.5 text-[13px]">Vous êtes hors ligne : vos demandes s’afficheront au retour de la connexion.</p>}
      {!loaded && !offline ? (
        <div className="grid place-items-center py-16 text-muted-foreground"><Loader2 className="animate-spin" /></div>
      ) : tickets.length === 0 ? (
        <Card><EmptyState icon={<MessageCircle />} title="Aucune demande pour l’instant" description="Un problème, une question, une idée ? Écrivez-nous : une vraie personne vous répond." action={<Button onClick={() => show()}><Plus /> Écrire à l’équipe</Button>} /></Card>
      ) : (
        <Card className="divide-y">
          {tickets.map((x) => (
            <button key={x.id} type="button" onClick={() => router.push(`/aide/demandes?id=${x.id}`)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 text-left hover:bg-lav-50/70">
              {x.unread && <span className="size-2 shrink-0 rounded-full bg-danger" aria-label="Nouvelle réponse" />}
              <span className="min-w-[min(100%,14rem)] flex-1"><span className={cn('block truncate', x.unread && 'font-semibold')}>{x.subject}</span><span className="block text-[12.5px] text-muted-foreground">n° {x.number} · {SUPPORT_KINDS[x.kind].short} · {when(x.updatedAt)}</span></span>
              <Badge tone={TONE[x.status]}>{SUPPORT_STATUS[x.status].label}</Badge>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}

export default function Page() { return <Suspense><Requests /></Suspense>; }

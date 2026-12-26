'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Check, FileText, Mail, PackageCheck, Plus, Receipt, Scale, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { finenessLabel, formatGrams } from '@orfesync/metals';
import type { Order } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE, invoiceSummaries, isoDay } from '@/lib/domain/invoices';
import { removeWithUndo } from '@/lib/undo';
import {
  ORDER_STATUS_LABEL,
  clientMaterialBalance,
  dueLabel,
  orderProgress,
  releaseClientMaterial,
  toggleStep,
  type ClientMaterialLine,
  type OrderStatus,
} from '@/lib/domain/orders';
import { isEmail, sendOrQueue } from '@/lib/domain/outbox';
import { workshopName } from '@/lib/domain/workshop';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { PhotoPicker } from '@/components/photo-picker';
import { StatusPill, WeightInput } from '@/components/metal';
import { cn, fmtDate, fmtRelative, money } from '@/lib/utils';

export function OrderSheet({ order }: { order: Order }) {
  const router = useRouter();
  const w = useWorkshop();
  const client = useTable('clients').find((c) => c.id === order.clientId);
  const invoices = useTable('invoices');
  const movements = useTable('movements');
  const purchases = useTable('purchases');
  const [newStep, setNewStep] = useState('');
  const [release, setRelease] = useState<ClientMaterialLine | null>(null);
  const [tracking, setTracking] = useState(false);
  const update = (p: Partial<Order>) => db().update('orders', order.id, p);

  const material = useMemo(() => clientMaterialBalance(db(), order), [order, movements, purchases]); // eslint-disable-line react-hooks/exhaustive-deps
  const docs = useMemo(
    () => invoices.filter((r) => !r.deletedAt && (r.orderId === order.id || r.id === order.quoteId || order.invoiceIds.includes(r.id))).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [invoices, order],
  );
  const quote = docs.find((d) => d.kind === 'quote');
  const hasInvoice = docs.some((d) => d.kind === 'invoice');
  const remaining = material.reduce((s, l) => s + l.remainingMg, 0);
  const done = order.steps.filter((s) => s.done).length;
  const summaries = useMemo(() => invoiceSummaries(invoices, w), [invoices, w]);
  const dueCents = docs.filter((d) => (d.kind === 'invoice' || d.kind === 'deposit') && d.status !== 'draft' && d.status !== 'cancelled').reduce((s, d) => s + Math.max(0, summaries.get(d.id)?.balanceCents ?? 0), 0);
  const progress = orderProgress(order, isoDay());
  const nextIndex = order.steps.findIndex((s) => !s.done);

  async function removeStep(i: number) {
    const before = order.steps;
    await update({ steps: before.filter((_, j) => j !== i) });
    toast(`Étape « ${before[i]!.label} » retirée`, { duration: 8000, action: { label: 'Annuler', onClick: () => void update({ steps: before }) } });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px]">
      {(order.status === 'open' || order.status === 'ready' || (order.status === 'delivered' && remaining > 0)) && (
        <Card className={cn('lg:col-span-2', progress.late ? 'border-danger/40' : order.status === 'ready' ? 'border-primary/40' : '')}>
          <CardBody className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-4 pb-4">
            <div className="min-w-[min(100%,14rem)] flex-1">
              {order.status === 'ready' ? (
                <p className="font-medium text-primary-strong">Prête à remettre à {client ? (client.firstName || clientName(client)) : 'la cliente'}</p>
              ) : order.status === 'open' ? (
                <p className="font-medium">{progress.next ? <>Prochaine étape : {progress.next}</> : 'Toutes les étapes sont faites'}</p>
              ) : null}
              <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted-foreground">
                {progress.total > 0 && <span>{progress.done}/{progress.total} étapes</span>}
                {progress.daysLeft !== undefined && <span className={cn(progress.late ? 'font-medium text-danger' : progress.daysLeft <= 3 ? 'text-warning' : '')}>Promise pour le {fmtDate(order.dueDate, 'd MMM')} ({dueLabel(progress.daysLeft)})</span>}
                {dueCents > 0 && <span className="text-warning">Reste à encaisser : <b className="font-mono">{money(dueCents)}</b></span>}
                {remaining > 0 && <span className="flex items-center gap-1 text-warning"><AlertTriangle className="size-3.5" />{formatGrams(remaining)} de matière cliente à l’atelier</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {order.status === 'open' && nextIndex >= 0 && <Button variant="outline" onClick={() => toggleStep(db(), order, nextIndex)}><Check />Fait : {order.steps[nextIndex]!.label}</Button>}
              {order.status === 'open' && nextIndex < 0 && <Button onClick={() => update({ status: 'ready' })}><Check />Marquer prête</Button>}
              {order.status === 'ready' && <Button onClick={async () => { await update({ status: 'delivered' }); toast.success('Commande livrée'); }}><PackageCheck />Marquer livrée</Button>}
            </div>
          </CardBody>
        </Card>
      )}
      <div className="grid min-w-0 content-start gap-5">
        <Card>
          <CardHeader title="Étapes" description={`${done} sur ${order.steps.length}`} />
          <CardBody className="grid gap-1">
            {order.steps.map((s, i) => (
              <div key={i} className="group flex items-center gap-3 py-1">
                <button type="button" onClick={() => toggleStep(db(), order, i)} aria-label={s.done ? 'Marquer à faire' : 'Marquer comme fait'}
                  className={cn('grid size-6 shrink-0 place-items-center border pointer-coarse:size-8', s.done ? 'border-success bg-success text-white' : 'hover:border-foreground/40')}>
                  {s.done && <Check className="size-4" />}
                </button>
                <span className={cn('flex-1', s.done && 'text-muted-foreground line-through')}>{s.label}</span>
                {s.at && s.done && <span className="text-[12px] text-muted-foreground">{fmtDate(s.at, 'd MMM')}</span>}
                <button type="button" aria-label="Retirer l’étape" className="grid size-7 place-items-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:size-10 pointer-coarse:opacity-100" onClick={() => void removeStep(i)}><X className="size-4 text-muted-foreground" /></button>
              </div>
            ))}
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!newStep.trim()) return; void update({ steps: [...order.steps, { label: newStep.trim(), done: false }] }); setNewStep(''); }}>
              <Input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Ajouter une étape (gravure, sertissage…)" />
              <Button type="submit" variant="outline" size="icon" aria-label="Ajouter"><Plus /></Button>
            </form>
          </CardBody>
        </Card>

        {(order.type === 'transformation' || material.length > 0) && (
          <Card>
            <CardHeader title="Matière de la cliente" icon={<Scale />} description="Elle reste sa propriété : entrée au livre de police à la réception, sortie à la restitution ou à la livraison."
              action={<Button asChild size="sm" variant="outline"><Link href={`/achats/nouveau?type=cliente&commande=${order.id}&client=${order.clientId}`}><Plus />Réception</Link></Button>} />
            <CardBody className="divide-y p-0">
              {material.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucune matière reçue pour cette commande. Pesez-la à la réception : elle entre au livre de police.</p>}
              {material.map((l) => (
                <div key={l.inMovement.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-[14px]">
                  <span className="min-w-[min(100%,14rem)] flex-1">
                    {l.purchase.lines.find((x) => x.materialId === l.inMovement.materialId)?.designation ?? 'Matière'}
                    <span className="block text-[12px] text-muted-foreground">{l.inMovement.metal ? finenessLabel(l.inMovement.metal, l.inMovement.fineness) : ''} · reçue le {fmtDate(l.inMovement.at)} · {l.purchase.number}</span>
                  </span>
                  <span className="font-mono text-[13px]">{formatGrams(l.remainingMg)}<span className="text-muted-foreground"> / {formatGrams(l.receivedMg)}</span></span>
                  {l.remainingMg > 0 && <Button size="sm" variant="outline" onClick={() => setRelease(l)}>Restituer / intégrer</Button>}
                </div>
              ))}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title="Photos" description="Croquis, pièce d’origine, étapes, rendu final." />
          <CardBody><PhotoPicker ids={order.photoBlobIds} onChange={(ids) => update({ photoBlobIds: ids })} max={12} /></CardBody>
        </Card>
      </div>

      <div className="grid content-start gap-5">
        <Card>
          <CardBody className="grid gap-3 pt-5">
            <Field label="Statut">
              <NativeSelect value={order.status} onChange={(e) => update({ status: e.target.value as OrderStatus })}>
                {(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
              </NativeSelect>
            </Field>
            {order.status === 'delivered' && remaining > 0 && <p className="text-[12.5px] text-warning">Il reste {formatGrams(remaining)} de matière cliente à l’atelier : restituez-la ou indiquez qu’elle est intégrée à la pièce.</p>}
            <Field label="Pour le"><DateInput value={order.dueDate ?? ''} onValueChange={(v) => update({ dueDate: v || undefined })} /></Field>
            <Field label="Titre"><Input defaultValue={order.title} onBlur={(e) => e.target.value.trim() && e.target.value !== order.title && update({ title: e.target.value.trim() })} /></Field>
            <Field label="Notes"><Textarea defaultValue={order.notes ?? ''} onBlur={(e) => e.target.value !== (order.notes ?? '') && update({ notes: e.target.value })} /></Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Devis et factures" icon={<Receipt />} />
          <CardBody className="grid gap-2">
            {docs.map((r) => {
              const sm = summaries.get(r.id);
              if (!sm) return null;
              const s = sm.status;
              return (
                <Link key={r.id} href={`/factures/fiche?id=${r.id}`} className="flex items-center gap-2 border px-3 py-2 text-[13.5px] hover:bg-muted/60">
                  <span className="flex-1">{KIND_LABEL[r.kind]} <span className="font-mono text-[12px]">{r.number ?? '(brouillon)'}</span></span>
                  <span className="text-right font-mono text-[12.5px]">{money(sm.totalCents)}{sm.balanceCents > 0 && sm.balanceCents !== sm.totalCents && r.kind !== 'credit_note' && <span className="block text-[11px] text-muted-foreground">reste {money(sm.balanceCents)}</span>}</span>
                  <StatusPill tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</StatusPill>
                </Link>
              );
            })}
            <div className="grid gap-2 pt-1">
              {!quote && <Button asChild variant="outline"><Link href={`/factures/fiche?nouveau=1&type=quote&commande=${order.id}`}><FileText />Faire le devis</Link></Button>}
              {quote && quote.status !== 'draft' && <Button asChild variant="outline"><Link href={`/factures/fiche?id=${quote.id}`}>Acompte ou facture depuis le devis</Link></Button>}
              {!hasInvoice && <Button asChild variant="outline"><Link href={`/factures/fiche?nouveau=1&commande=${order.id}`}><Receipt />Facture sans devis</Link></Button>}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Suivi par e-mail" icon={<Mail />} description={order.trackingSentAt ? `Dernier envoi ${fmtRelative(order.trackingSentAt)}` : 'Facultatif : tenez la cliente au courant.'} />
          <CardBody><Button variant="outline" className="w-full" disabled={!client?.email} onClick={() => setTracking(true)}>{client?.email ? 'Envoyer le suivi' : 'Pas d’e-mail sur la fiche'}</Button></CardBody>
        </Card>

        <Button variant="ghost" className="text-danger" onClick={async () => {
          if (docs.some((d) => d.status !== 'draft') || material.length) return void toast.error('Cette commande a des documents émis ou de la matière cliente : passez-la plutôt en « Annulée ».');
          await removeWithUndo('orders', order.id, `Commande ${order.number} supprimée`);
          router.replace('/commandes');
        }}><Trash2 />Supprimer la commande</Button>
      </div>

      {release && <ReleaseDialog order={order} line={release} onClose={() => setRelease(null)} />}
      {tracking && client?.email && <TrackingDialog order={order} to={client.email} name={client.firstName || clientName(client)} workshop={workshopName(w)} replyTo={w.email} onClose={() => setTracking(false)} />}
    </div>
  );
}

function ReleaseDialog({ order, line, onClose }: { order: Order; line: ClientMaterialLine; onClose: () => void }) {
  const [mg, setMg] = useState<number | undefined>(line.remainingMg);
  const [how, setHow] = useState<'returned' | 'integrated'>('integrated');
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent title="Matière de la cliente" description={`Encore à l’atelier : ${formatGrams(line.remainingMg)}. La sortie s’inscrit au livre de police.`}>
        <div className="grid gap-4 p-4 sm:p-6">
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
            {([['integrated', 'Intégrée à la pièce livrée'], ['returned', 'Restituée à la cliente']] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={how === k} onClick={() => setHow(k)} className={cn('border px-3 py-2 text-left text-sm', how === k ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>{l}</button>
            ))}
          </div>
          <Field label="Poids" hint="Pesé à la livraison ou à la restitution."><WeightInput valueMg={mg} onChangeMg={setMg} /></Field>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Annuler</Button>
            <Button onClick={async () => {
              try {
                await releaseClientMaterial(db(), order, line, mg ?? 0, how);
                toast.success('Sortie enregistrée au journal et au livre de police');
                onClose();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Valider</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function TrackingDialog({ order, to, name, workshop, replyTo, onClose }: { order: Order; to: string; name: string; workshop: string; replyTo?: string; onClose: () => void }) {
  const done = order.steps.filter((s) => s.done).map((s) => s.label);
  const next = order.steps.find((s) => !s.done)?.label;
  const [message, setMessage] = useState(
    `Bonjour ${name},\n\nDes nouvelles de votre commande « ${order.title} » : ${done.length ? `c’est fait pour ${done.map((x) => x.toLowerCase()).join(', ')}` : 'elle est bien lancée'}.${next ? ` Prochaine étape : ${next.toLowerCase()}.` : order.status === 'ready' ? ' Elle est prête !' : ''}${order.dueDate ? `\n\nNous visons toujours le ${fmtDate(order.dueDate, 'd MMMM')}.` : ''}\n\nÀ très vite,\n${workshop}`,
  );
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent title="Envoyer le suivi" description={`À ${to}`}>
        <div className="grid gap-4 p-4 sm:p-6">
          <Textarea rows={10} value={message} onChange={(e) => setMessage(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Annuler</Button>
            <Button onClick={async () => {
              try {
                const r = await sendOrQueue(db(), {
                  template: 'order',
                  to,
                  subject: `Votre commande — ${workshop}`,
                  title: order.title,
                  paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
                  ...(replyTo && isEmail(replyTo) ? { replyTo } : {}),
                  ref: { table: 'orders', id: order.id },
                });
                toast.success(r === 'sent' ? 'Suivi envoyé' : 'Hors connexion : le suivi partira au retour du réseau');
                onClose();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}><Mail />Envoyer</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}


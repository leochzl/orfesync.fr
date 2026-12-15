'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BellRing, Download, Eye, FileMinus, FileText, Gem, Mail, Receipt, Trash2, Wallet } from 'lucide-react';
import { confirmDialog } from '@/components/ui/confirm';
import { toast } from 'sonner';
import type { InvoiceRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { addressLine } from '@/lib/domain/clients';
import {
  KIND_LABEL,
  METHOD_LABEL,
  NATURE_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  creditNotesOf,
  depositsOf,
  displayStatus,
  draftCreditNote,
  daysLate,
  invoiceFromQuote,
  netBalance,
  reminderDue,
  removePayment,
  totalsOf,
} from '@/lib/domain/invoices';
import { lineTotalCents } from '@orfesync/finance';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { MetalBadge, StatusPill } from '@/components/metal';
import { CertificateDialog } from '@/features/certificates/certificate-dialog';
import { DepositDialog, PaymentDialog, PdfPreviewDialog, SendDialog, downloadInvoicePdf } from './dialogs';
import { fmtDate, fmtRelative, money } from '@/lib/utils';

/** Document émis : figé. Paiements, relances, envoi, avoir, devis → facture. */
export function InvoiceView({ rec }: { rec: InvoiceRecord }) {
  const router = useRouter();
  const w = useWorkshop();
  const all = useTable('invoices');
  const pieces = useTable('pieces');
  const orders = useTable('orders');
  const [dialog, setDialog] = useState<null | 'pay' | 'send' | 'remind' | 'preview' | 'deposit'>(null);
  const [certPiece, setCertPiece] = useState<string | null>(null);
  const totals = totalsOf(rec, w);
  const status = displayStatus(rec, all, w);
  const balance = netBalance(rec, all, w);
  const reminder = useMemo(() => (rec.kind === 'invoice' || rec.kind === 'deposit' ? reminderDue(rec, all, w) : null), [rec, all, w]);
  const credits = creditNotesOf(rec, all);
  const deposits = depositsOf(rec, all);
  const origin = rec.creditFor ? all.find((x) => x.id === rec.creditFor) : undefined;
  const quote = rec.quoteId ? all.find((x) => x.id === rec.quoteId) : undefined;
  const fromQuote = rec.kind === 'quote' ? all.filter((x) => !x.deletedAt && x.quoteId === rec.id) : [];
  const order = rec.orderId ? orders.find((o) => o.id === rec.orderId) : undefined;
  const snap = rec.clientSnapshot;
  const billing = rec.kind === 'invoice' || rec.kind === 'deposit';
  const lateDays = billing && balance > 0 ? daysLate(rec.dueAt) : 0;
  const sentReminders = rec.remindersSent?.length ?? 0;
  const pendingQuote = rec.kind === 'quote' && status === 'quote';

  async function deletePayment(i: number) {
    const p = rec.payments[i]!;
    const ok = await confirmDialog({
      title: rec.kind === 'credit_note' ? 'Supprimer ce remboursement ?' : 'Supprimer ce paiement ?',
      description: `${money(p.amountCents)} du ${fmtDate(p.at)} (${METHOD_LABEL[p.method]}). Pour une saisie erronée : le reste dû remonte d’autant et l’encaissement sort du livre des recettes.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    await removePayment(db(), rec.id, i);
    toast.success('Paiement supprimé');
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_260px] xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="grid min-w-0 content-start gap-5">
        <Card>
          <CardHeader title={<span className="flex flex-wrap items-center gap-2">{KIND_LABEL[rec.kind]} <span className="font-mono">{rec.number}</span><StatusPill tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</StatusPill></span>}
            description={`Émis le ${fmtDate(rec.issuedAt)}${rec.dueAt ? ` · ${rec.kind === 'quote' ? 'valable jusqu’au' : 'échéance'} ${fmtDate(rec.dueAt)}` : ''}${rec.sentAt ? ` · envoyé ${fmtRelative(rec.sentAt)}` : ''}`} icon={<FileText />} />
          <CardBody className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="border p-3 text-[13.5px]">
                <p className="mb-1 text-[11px] uppercase tracking-wider text-muted-foreground">Client</p>
                {rec.clientId ? <Link href={`/clients/fiche?id=${rec.clientId}`} className="font-medium hover:underline">{snap?.name}</Link> : <p className="font-medium">{snap?.name}</p>}
                {snap?.address && <p className="text-muted-foreground">{addressLine(snap.address)}</p>}
                {snap?.siret && <p className="text-muted-foreground">SIRET {snap.siret}</p>}
                {snap?.email && <p className="text-muted-foreground">{snap.email}</p>}
              </div>
              <div className="grid content-start gap-1 text-[13.5px]">
                {origin && <p>Avoir sur la facture <Link className="font-mono underline" href={`/factures/fiche?id=${origin.id}`}>{origin.number}</Link></p>}
                {quote && <p>Issu du devis <Link className="font-mono underline" href={`/factures/fiche?id=${quote.id}`}>{quote.number}</Link></p>}
                {order && <p>Commande <Link className="font-mono underline" href={`/commandes/fiche?id=${order.id}`}>{order.number}</Link> — {order.title}</p>}
                {rec.consignmentId && <p>Règlement de dépôt <Link className="underline" href={`/confies/depot?id=${rec.consignmentId}`}>voir le dépôt</Link></p>}
                {credits.map((c) => <p key={c.id}>Avoir <Link className="font-mono underline" href={`/factures/fiche?id=${c.id}`}>{c.number}</Link> : {money(totalsOf(c, w).ttcCents)}</p>)}
                {fromQuote.map((x) => <p key={x.id}>{KIND_LABEL[x.kind]} <Link className="font-mono underline" href={`/factures/fiche?id=${x.id}`}>{x.number ?? 'brouillon'}</Link></p>)}
              </div>
            </div>
            {/* Téléphone : une ligne par article, total à droite */}
            <ul className="divide-y border-y md:hidden">
              {rec.lines.map((l, i) => {
                const p = l.pieceId ? pieces.find((x) => x.id === l.pieceId) : undefined;
                return (
                  <li key={i} className="flex items-start gap-3 py-2.5 text-[13.5px]">
                    <div className="min-w-0 flex-1">
                      <p className="[overflow-wrap:anywhere]">{l.label}</p>
                      <p className="text-[12.5px] text-muted-foreground">{NATURE_LABEL[l.nature]} · <span className="font-mono">{String(l.qty).replace('.', ',')} × {money(l.unitPriceCents)}</span></p>
                      {p && <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground"><Link href={`/pieces/fiche?id=${p.id}`} className="font-mono hover:underline">{p.ref}</Link><MetalBadge metal={p.metal} fineness={l.fineness ?? p.fineness} /></p>}
                    </div>
                    <p className="shrink-0 text-right font-mono tabular-nums">{money(lineTotalCents(l))}</p>
                    {p && rec.kind === 'invoice' && <Button size="icon-sm" variant="ghost" className="-my-1 -mr-2 shrink-0" title="Certificat d’authenticité" aria-label="Certificat d’authenticité" onClick={() => setCertPiece(p.id)}><Gem /></Button>}
                  </li>
                );
              })}
            </ul>
            {/* iPad et ordinateur : tableau */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-[13.5px]">
                <thead><tr className="border-b text-left text-[12px] text-muted-foreground"><th className="py-2 font-medium">Désignation</th><th className="hidden font-medium xl:table-cell">Nature</th><th className="pl-3 text-right font-medium">Qté</th><th className="pl-3 text-right font-medium">Prix unitaire</th><th className="pl-3 text-right font-medium">Total</th><th /></tr></thead>
                <tbody>
                  {rec.lines.map((l, i) => {
                    const p = l.pieceId ? pieces.find((x) => x.id === l.pieceId) : undefined;
                    return (
                      <tr key={i} className="border-b align-top">
                        <td className="py-2 pr-3">
                          <p>{l.label}<span className="block text-[12px] text-muted-foreground xl:hidden">{NATURE_LABEL[l.nature]}</span></p>
                          {p && <p className="mt-0.5 flex items-center gap-2 text-[12px] text-muted-foreground"><Link href={`/pieces/fiche?id=${p.id}`} className="font-mono hover:underline">{p.ref}</Link><MetalBadge metal={p.metal} fineness={l.fineness ?? p.fineness} /></p>}
                        </td>
                        <td className="hidden py-2 pr-3 text-muted-foreground xl:table-cell">{NATURE_LABEL[l.nature]}</td>
                        <td className="py-2 pl-3 text-right font-mono tabular-nums">{String(l.qty).replace('.', ',')}</td>
                        <td className="whitespace-nowrap py-2 pl-3 text-right font-mono tabular-nums">{money(l.unitPriceCents)}</td>
                        <td className="whitespace-nowrap py-2 pl-3 text-right font-mono tabular-nums">{money(lineTotalCents(l))}</td>
                        <td className="pl-2 text-right">{p && rec.kind === 'invoice' && <Button size="icon-sm" variant="ghost" title="Certificat d’authenticité" aria-label="Certificat d’authenticité" onClick={() => setCertPiece(p.id)}><Gem /></Button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="ml-auto grid w-full max-w-xs gap-1 text-[14px]">
              {totals.bySale.htCents > 0 && totals.byService.htCents > 0 && (
                <>
                  <Line label="Dont ventes" value={money(totals.bySale.htCents)} />
                  <Line label="Dont prestations" value={money(totals.byService.htCents)} />
                </>
              )}
              {w.vatRegime === 'assujetti' && <Line label="TVA" value={money(totals.vatCents)} />}
              <div className="flex justify-between border-t pt-1.5 font-semibold"><span>Total</span><span className="font-mono">{money(totals.ttcCents)}</span></div>
              {deposits.map((d) => <Line key={d.id} label={`Acompte ${d.number}`} value={`− ${money(totalsOf(d, w).ttcCents)}`} />)}
              {rec.kind !== 'quote' && <div className="flex justify-between font-medium"><span>{rec.kind === 'credit_note' ? 'Reste à rembourser' : 'Reste dû'}</span><span className="font-mono">{money(Math.max(0, balance))}</span></div>}
            </div>
          </CardBody>
        </Card>

        {rec.kind !== 'quote' && (
          <Card>
            <CardHeader title={rec.kind === 'credit_note' ? 'Remboursements' : 'Paiements'} icon={<Wallet />}
              action={balance > 0 && <Button size="sm" onClick={() => setDialog('pay')}>{rec.kind === 'credit_note' ? 'Enregistrer un remboursement' : 'Enregistrer un paiement'}</Button>} />
            <CardBody className="divide-y p-0">
              {rec.payments.length === 0 && <p className="px-5 pb-4 text-[13.5px] text-muted-foreground">Aucun encaissement enregistré.</p>}
              {rec.payments.map((p, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                  <span className="w-28 text-muted-foreground">{fmtDate(p.at)}</span>
                  <span className="flex-1">{METHOD_LABEL[p.method]}</span>
                  <span className="font-mono">{money(p.amountCents)}</span>
                  <Button size="icon-sm" variant="ghost" aria-label="Supprimer ce paiement" onClick={() => void deletePayment(i)}><Trash2 /></Button>
                </div>
              ))}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader title="Mentions figées" description="Recopiées à l’émission ; elles ne changent plus même si vos réglages changent." />
          <CardBody><ul className="grid gap-0.5 text-[13px] text-muted-foreground">{(rec.mentions ?? []).map((m) => <li key={m}>{m}</li>)}</ul></CardBody>
        </Card>
      </div>

      <div className="order-first grid content-start gap-3 lg:order-none">
        {billing && balance > 0 && !reminder && (
          <Card className={lateDays ? 'border-danger/30' : 'border-warning/40'}>
            <CardHeader title={`Reste dû : ${money(balance)}`} icon={<Wallet />} description={lateDays ? `Échue depuis ${lateDays} j${sentReminders ? ` · ${sentReminders} relance${sentReminders > 1 ? 's' : ''} envoyée${sentReminders > 1 ? 's' : ''}` : ''}` : rec.dueAt ? `Échéance le ${fmtDate(rec.dueAt)}` : undefined} />
            <CardBody><Button className="w-full" onClick={() => setDialog('pay')}><Wallet />Enregistrer un paiement</Button></CardBody>
          </Card>
        )}
        {rec.kind === 'credit_note' && balance > 0 && (
          <Card className="border-warning/40">
            <CardHeader title={`À rembourser : ${money(balance)}`} icon={<Wallet />} />
            <CardBody><Button className="w-full" onClick={() => setDialog('pay')}><Wallet />Enregistrer un remboursement</Button></CardBody>
          </Card>
        )}
        {pendingQuote && (
          <Card className="border-primary/30">
            <CardHeader title="Devis en attente de réponse" icon={<FileText />} description={rec.dueAt ? `Valable jusqu’au ${fmtDate(rec.dueAt)}` : 'Accepté ? Facturez un acompte ou le tout.'} />
            <CardBody className="grid gap-2">
              <Button onClick={async () => {
                const r = await invoiceFromQuote(db(), rec.id);
                router.push(`/factures/fiche?id=${r.id}`);
              }}><Receipt />Transformer en facture</Button>
              <Button variant="outline" onClick={() => setDialog('deposit')}>Facture d’acompte…</Button>
            </CardBody>
          </Card>
        )}
        {billing && reminder && (
          <Card className="border-danger/30">
            <CardHeader title={`Relance n° ${reminder.level} à envoyer`} icon={<BellRing />} description={`${reminder.daysOverdue} jours de retard · reste ${money(reminder.balanceCents)}${reminder.nextOn ? ` · relance suivante le ${fmtDate(reminder.nextOn)}` : ''}`} />
            <CardBody className="grid gap-2">
              <Button className="w-full" onClick={() => setDialog('remind')}><BellRing />Envoyer la relance</Button>
              <Button className="w-full" variant="outline" onClick={() => setDialog('pay')}><Wallet />Enregistrer un paiement</Button>
            </CardBody>
          </Card>
        )}
        {billing && (rec.remindersSent?.length ?? 0) > 0 && <p className="text-[12.5px] text-muted-foreground">Relances envoyées : {rec.remindersSent!.map((x) => fmtDate(x, 'd MMM')).join(', ')}</p>}
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-1">
          <Button variant="outline" onClick={() => setDialog('send')}><Mail />{rec.sentAt ? 'Renvoyer' : 'Envoyer'}<span className="hidden lg:inline"> par e-mail</span></Button>
          <Button variant="outline" onClick={() => setDialog('preview')}><Eye />Aperçu<span className="hidden lg:inline"> PDF</span></Button>
          <Button variant="outline" onClick={() => downloadInvoicePdf(rec)}><Download />Télécharger<span className="hidden lg:inline"> le PDF</span></Button>
        {billing && (
          <Button variant="outline" onClick={async () => {
            try {
              const r = await draftCreditNote(db(), rec.id);
              toast.success('Avoir en brouillon : ajustez les lignes puis émettez-le');
              router.push(`/factures/fiche?id=${r.id}`);
            } catch (e) {
              toast.error((e as Error).message);
            }
          }}><FileMinus />Faire un avoir</Button>
        )}
        </div>
        <p className="hidden pt-2 text-[12px] text-muted-foreground lg:block">Un document émis ne se modifie plus. Pour corriger une facture : faites un avoir, puis une nouvelle facture.</p>
      </div>

      <PaymentDialog rec={rec} open={dialog === 'pay'} onOpenChange={(v) => setDialog(v ? 'pay' : null)} />
      <SendDialog rec={rec} mode="document" open={dialog === 'send'} onOpenChange={(v) => setDialog(v ? 'send' : null)} />
      <SendDialog rec={rec} mode="reminder" open={dialog === 'remind'} onOpenChange={(v) => setDialog(v ? 'remind' : null)} />
      {rec.kind === 'quote' && <DepositDialog rec={rec} open={dialog === 'deposit'} onOpenChange={(v) => setDialog(v ? 'deposit' : null)} onCreated={(id) => router.push(`/factures/fiche?id=${id}`)} />}
      <PdfPreviewDialog rec={rec} open={dialog === 'preview'} onOpenChange={(v) => setDialog(v ? 'preview' : null)} />
      {certPiece && <CertificateDialog pieceId={certPiece} open onOpenChange={(v) => !v && setCertPiece(null)} />}
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between text-muted-foreground"><span>{label}</span><span className="font-mono">{value}</span></div>;
}

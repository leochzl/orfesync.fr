'use client';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { InvoiceRecord } from '@orfesync/db-local';
import type { PaymentMethod } from '@orfesync/stock';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import {
  KIND_LABEL,
  METHOD_LABEL,
  depositFromQuote,
  isoDay,
  issueDocument,
  netBalance,
  planIssue,
  printData,
  recordPayment,
  reminderDue,
  totalsOf,
} from '@/lib/domain/invoices';
import { blobToBase64, isEmail, sendOrQueue, type MailPayload } from '@/lib/domain/outbox';
import { workshopName } from '@/lib/domain/workshop';
import { downloadBlob } from '@/lib/download';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { DateInput } from '@/components/ui/date-input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { MoneyInput } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

// ------------------------------------------------------------------ PDF
export async function invoicePdf(rec: InvoiceRecord): Promise<Blob> {
  const { renderInvoicePdf } = await import('./invoice-pdf');
  return renderInvoicePdf(printData(db(), rec));
}
export const pdfName = (rec: InvoiceRecord) => `${rec.number ?? `brouillon-${KIND_LABEL[rec.kind].toLowerCase().replace(/[^a-z]+/g, '-')}`}.pdf`;
export async function downloadInvoicePdf(rec: InvoiceRecord) {
  downloadBlob(pdfName(rec), await invoicePdf(rec));
}

/** Aperçu PDF (généré sur l'appareil). */
export function PdfPreviewDialog({ rec, open, onOpenChange }: { rec: InvoiceRecord; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let u: string | null = null;
    let live = true;
    invoicePdf(rec)
      .then((b) => {
        u = URL.createObjectURL(b);
        if (live) setUrl(u);
      })
      .catch((e) => toast.error(`Aperçu impossible : ${(e as Error).message}`));
    return () => {
      live = false;
      if (u) URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [open, rec]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Aperçu — ${KIND_LABEL[rec.kind]} ${rec.number ?? '(brouillon)'}`} wide className="sm:max-w-4xl">
        <div className="h-[75dvh] bg-muted">
          {url ? <iframe title="Aperçu PDF" src={url} className="size-full" /> : <div className="grid size-full place-items-center text-muted-foreground"><Loader2 className="size-6 animate-spin" /></div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ émission
export function IssueDialog({ rec, open, onOpenChange, onIssued }: { rec: InvoiceRecord; open: boolean; onOpenChange: (v: boolean) => void; onIssued?: () => void }) {
  const [returnPieces, setReturnPieces] = useState(true);
  const pieces = useTable('pieces');
  const locations = useTable('locations');
  const plan = useMemo(() => (open ? planIssue(db(), rec, { returnPieces }) : null), [open, rec, returnPieces, pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const locName = (id: string) => (id === 'outside' ? 'hors stock' : (locations.find((l) => l.id === id)?.name ?? 'atelier'));
  const hasPieces = rec.lines.some((l) => l.pieceId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Émettre ${rec.kind === 'invoice' ? 'la facture' : rec.kind === 'quote' ? 'le devis' : rec.kind === 'credit_note' ? 'l’avoir' : 'la facture d’acompte'}`} description="Une fois émis, le document est figé : il ne se modifie plus (correction par un avoir).">
        <div className="grid gap-4 p-4 sm:p-6">
          {plan && (
            <ul className="grid gap-2 text-[14px]">
              <li className="flex gap-2"><ArrowRight className="mt-0.5 size-4 text-primary" />Numéro attribué : <span className="font-mono font-medium">{plan.number}</span></li>
              <li className="flex gap-2"><ArrowRight className="mt-0.5 size-4 text-primary" />Le client et les mentions sont recopiés tels quels sur le document.</li>
              {plan.stockLines.map((s) => (
                <li key={s.pieceId} className="flex gap-2"><ArrowRight className="mt-0.5 size-4 text-primary" />
                  <span><span className="font-mono">{s.ref}</span> {rec.kind === 'invoice' ? 'sort du stock' : 'revient à l’atelier'} ({locName(s.from)} → {locName(s.to)}){rec.kind === 'invoice' ? ' et s’inscrit au livre de police si elle est en métal précieux' : ''}.</span>
                </li>
              ))}
              {plan.skipped.map((s, i) => <li key={i} className="flex gap-2 text-muted-foreground"><ArrowRight className="mt-0.5 size-4" />{s}</li>)}
            </ul>
          )}
          {rec.kind === 'credit_note' && hasPieces && (
            <Checkbox checked={returnPieces} onChange={(e) => setReturnPieces(e.target.checked)} label="Les pièces reviennent à l’atelier (retour de la cliente)" />
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button onClick={async () => {
              try {
                const r = await issueDocument(db(), rec.id, { returnPieces });
                toast.success(`${KIND_LABEL[rec.kind]} ${r.number} émis${rec.kind === 'invoice' || rec.kind === 'deposit' ? 'e' : ''}`);
                onOpenChange(false);
                onIssued?.();
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}>Émettre</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ paiement
export function PaymentDialog({ rec, open, onOpenChange }: { rec: InvoiceRecord; open: boolean; onOpenChange: (v: boolean) => void }) {
  const w = useWorkshop();
  const all = useTable('invoices');
  const balance = useMemo(() => netBalance(rec, all, w), [rec, all, w]);
  const [amount, setAmount] = useState<number | undefined>(undefined);
  const [at, setAt] = useState(isoDay());
  const [method, setMethod] = useState<PaymentMethod>('transfer');
  useEffect(() => {
    if (open) {
      setAmount(Math.max(0, balance));
      setAt(isoDay());
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const refund = rec.kind === 'credit_note';
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={refund ? 'Enregistrer un remboursement' : 'Enregistrer un paiement'} description={`Reste ${refund ? 'à rembourser' : 'dû'} : ${money(balance)}`}>
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => e.preventDefault()}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Montant"><MoneyInput valueCents={amount} onChangeCents={setAmount} /></Field>
            <Field label="Date"><DateInput value={at} onValueChange={(v) => setAt(v || isoDay())} clearable={false} /></Field>
          </div>
          <Field label="Mode de paiement">
            <NativeSelect value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
            </NativeSelect>
          </Field>
          <p className="text-[12.5px] text-muted-foreground">L’encaissement entre au livre des recettes à cette date (Ma compta).</p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" onClick={async () => {
              if (!amount || amount <= 0) return void toast.error('Montant invalide.');
              await recordPayment(db(), rec.id, { at, amountCents: amount, method });
              toast.success(refund ? 'Remboursement enregistré' : 'Paiement enregistré');
              onOpenChange(false);
            }}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ acompte depuis un devis
/** Facture d'acompte (brouillon) : pourcentage du devis, montant affiché avant de créer (remplace `prompt`). */
export function DepositDialog({ rec, open, onOpenChange, onCreated }: { rec: InvoiceRecord; open: boolean; onOpenChange: (v: boolean) => void; onCreated: (id: string) => void }) {
  const w = useWorkshop();
  const [pct, setPct] = useState('30');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setPct('30');
  }, [open]);
  const value = Number(pct.replace(',', '.'));
  const valid = value > 0 && value <= 100;
  const t = totalsOf(rec, w);
  const amountHt = valid ? Math.round((t.htCents * value) / 100) : 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Facture d’acompte" description={`Sur le devis ${rec.number ?? ''} (${money(t.htCents)}${w.vatRegime === 'assujetti' ? ' HT' : ''}). Elle sera déduite de la facture finale.`}>
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy) return;
          setBusy(true);
          try {
            const r = await depositFromQuote(db(), rec.id, value);
            onOpenChange(false);
            onCreated(r.id);
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Pourcentages courants">
            {['30', '40', '50'].map((v) => (
              <button key={v} type="button" aria-pressed={pct === v} onClick={() => setPct(v)}
                className={cn('min-h-9 border px-3 text-[13px] pointer-coarse:min-h-11', pct === v ? 'border-primary bg-primary-soft font-medium text-primary-strong' : 'text-muted-foreground hover:text-foreground')}>{v} %</button>
            ))}
          </div>
          <Field label="Pourcentage du devis" hint={valid ? `Acompte : ${money(amountHt)}${w.vatRegime === 'assujetti' ? ' HT' : ''}` : 'Entre 1 et 100 %.'}>
            <Input autoFocus inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
          </Field>
          <p className="text-[12.5px] text-muted-foreground">Créée en brouillon : vérifiez-la puis émettez-la.</p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={!valid || busy}>Créer l’acompte</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ------------------------------------------------------------------ envoi par e-mail
/**
 * Lien « voir la facture » (publication `sent_invoice` via /api/publications). Désactivé tant qu'aucune page publique
 * ne lit ces publications (l'API renvoie `url: null` pour ce type) : on n'envoie rien au serveur pour rien.
 * Passer à `true` quand la page de consultation existera.
 */
const PUBLISH_INVOICE_LINK = false;
async function tryPublishLink(rec: InvoiceRecord, totalCents: number): Promise<string | null> {
  if (!PUBLISH_INVOICE_LINK) return null;
  try {
    const r = await fetch('/api/publications', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ kind: 'sent_invoice', refId: rec.id, payload: { number: rec.number, totalCents, dueAt: rec.dueAt ?? null, kind: rec.kind } }),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { url?: string };
    return j.url && /^https:\/\//.test(j.url) ? j.url : null;
  } catch {
    return null;
  }
}

export function SendDialog({ rec, open, onOpenChange, mode }: { rec: InvoiceRecord; open: boolean; onOpenChange: (v: boolean) => void; mode: 'document' | 'reminder' }) {
  const w = useWorkshop();
  const all = useTable('invoices');
  const client = useTable('clients').find((c) => c.id === rec.clientId);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    const d = printData(db(), rec);
    const name = workshopName(w);
    const balance = netBalance(rec, all, w);
    const reminder = reminderDue(rec, all, w);
    setTo(rec.clientSnapshot?.email ?? client?.email ?? '');
    if (mode === 'reminder') {
      setSubject(`Rappel — facture ${rec.number} — ${name}`);
      setMessage(
        `Bonjour,\n\nSauf erreur de notre part, la facture ${rec.number} du ${fmtDate(rec.issuedAt, 'd MMMM yyyy')}, arrivée à échéance le ${fmtDate(rec.dueAt, 'd MMMM yyyy')}, reste à régler : ${money(balance)}${reminder ? ` (${reminder.daysOverdue} jours de retard)` : ''}.\n\nVous la trouverez en pièce jointe. Si le règlement est déjà parti, merci de ne pas tenir compte de ce message.\n\nBelle journée,\n${name}`,
      );
    } else {
      const what = KIND_LABEL[rec.kind].toLowerCase();
      setSubject(`${KIND_LABEL[rec.kind]} ${rec.number} — ${name}`);
      setMessage(
        `Bonjour,\n\nVeuillez trouver ci-joint ${rec.kind === 'quote' ? 'le devis' : rec.kind === 'credit_note' ? 'l’avoir' : `votre ${what}`} ${rec.number} d’un montant de ${money(d.totals.ttcCents)}${rec.kind !== 'quote' && rec.kind !== 'credit_note' && rec.dueAt ? `, à régler avant le ${fmtDate(rec.dueAt, 'd MMMM yyyy')}` : ''}.\n\nMerci pour votre confiance,\n${name}`,
      );
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={mode === 'reminder' ? 'Envoyer une relance' : 'Envoyer par e-mail'} description="Le PDF est joint. Hors connexion, l’envoi part dès le retour du réseau.">
        <form className="grid gap-4 p-4 sm:p-6" onSubmit={(e) => e.preventDefault()}>
          <Field label="Destinataire"><Input type="email" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Objet"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Message"><Textarea rows={9} value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={busy} onClick={async () => {
              if (!isEmail(to)) return void toast.error('Adresse e-mail invalide.');
              setBusy(true);
              try {
                const pdf = await invoicePdf(rec);
                const d = printData(db(), rec);
                const link = mode === 'document' && navigator.onLine ? await tryPublishLink(rec, d.totals.ttcCents) : null;
                const payload: MailPayload = {
                  template: mode === 'reminder' ? 'reminder' : 'invoice',
                  to: to.trim(),
                  subject: subject.trim() || `${KIND_LABEL[rec.kind]} ${rec.number}`,
                  title: mode === 'reminder' ? 'Rappel de paiement' : `${KIND_LABEL[rec.kind]} ${rec.number}`,
                  paragraphs: message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean),
                  ...(w.email && isEmail(w.email) ? { replyTo: w.email } : {}),
                  ...(link ? { link: { label: `Voir ${rec.kind === 'quote' ? 'le devis' : 'le document'}`, url: link } } : {}),
                  attachment: { filename: pdfName(rec), contentBase64: await blobToBase64(pdf) },
                  ref: { table: 'invoices', id: rec.id },
                };
                const r = await sendOrQueue(db(), payload);
                toast.success(r === 'sent' ? 'E-mail envoyé' : 'Hors connexion : l’e-mail partira au retour du réseau');
                onOpenChange(false);
              } catch (e) {
                toast.error((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}>{busy ? <Loader2 className="animate-spin" /> : null}Envoyer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

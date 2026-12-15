'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Eye, Gem, Plus, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { VAT_PARAMS } from '@orfesync/finance';
import { OUTSIDE, activeMovements, sortMovements } from '@orfesync/stock';
import type { InvoiceRecord, MovementRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import {
  KIND_LABEL,
  NATURE_HINT,
  NATURE_LABEL,
  deleteDraft,
  restoreDraft,
  draftErrors,
  mentionsFor,
  saveDraft,
  totalsOf,
  type DraftLine,
  type InvoiceDraft,
} from '@/lib/domain/invoices';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Checkbox, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { MetalBadge, MoneyInput } from '@/components/metal';
import { NewClientDialog } from '@/features/clients/client-form';
import { IssueDialog, PdfPreviewDialog } from './dialogs';
import { cn, money } from '@/lib/utils';

/** Dernier emplacement connu de chaque pièce (journal, contre-mouvements exclus). */
export function pieceLocations(movements: readonly MovementRecord[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of sortMovements(activeMovements(movements.filter((x) => x.pieceId && !x.deletedAt)))) out.set(m.pieceId!, m.toLocationId);
  return out;
}

const EMPTY_LINE: DraftLine = { label: '', nature: '', qty: 1, unitPriceCents: 0 };

/**
 * Éditeur d'un brouillon (devis, facture, acompte, avoir) : lignes avec nature obligatoire,
 * mentions générées et manques signalés, aperçu PDF, émission.
 */
export function InvoiceEditor({ id, initial, autoOpen }: { id?: string; initial: InvoiceDraft; autoOpen?: string | null }) {
  const router = useRouter();
  const w = useWorkshop();
  const clients = useTable('clients');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const invoices = useTable('invoices');
  const [d, setD] = useState<InvoiceDraft>(initial);
  const savedId = id;
  const [newClient, setNewClient] = useState(false);
  const [preview, setPreview] = useState<InvoiceRecord | null>(null);
  const [issuing, setIssuing] = useState<InvoiceRecord | null>(null);
  const set = (p: Partial<InvoiceDraft>) => setD((x) => ({ ...x, ...p }));
  const setLine = (i: number, p: Partial<DraftLine>) => setD((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...p } : l)) }));

  const client = clients.find((c) => c.id === d.clientId);
  const b2b = client?.kind === 'b2b';
  const assujetti = w.vatRegime === 'assujetti';
  const locs = useMemo(() => pieceLocations(movements), [movements]);
  const inUse = new Set(d.lines.map((l) => l.pieceId).filter(Boolean));
  const pieceOptions = useMemo(
    () =>
      pieces
        .filter((p) => {
          const loc = locs.get(p.id);
          return loc && loc !== OUTSIDE;
        })
        .map((p) => ({ value: p.id, label: `${p.ref} — ${p.label}`, hint: money(b2b ? p.priceProCents : p.pricePublicCents), keywords: [p.ref] })),
    [pieces, locs, b2b],
  );
  const deposits = useMemo(() => {
    if (d.kind !== 'invoice' || !d.clientId) return [];
    const used = new Set(invoices.filter((x) => x.id !== savedId && !x.deletedAt).flatMap((x) => x.depositIds ?? []));
    return invoices.filter((x) => !x.deletedAt && x.kind === 'deposit' && x.status !== 'draft' && x.status !== 'cancelled' && x.clientId === d.clientId && !used.has(x.id));
  }, [invoices, d.kind, d.clientId, savedId]);

  const lines = d.lines.map((l) => ({ ...l, nature: l.nature || 'sale' }) as InvoiceRecord['lines'][number]);
  const totals = totalsOf({ lines }, w);
  const fake = { ...d, lines, series: '', payments: [], status: 'draft', id: savedId ?? 'new' } as unknown as InvoiceRecord;
  const { mentions, missing, disclaimer } = useMemo(() => mentionsFor(db(), fake), [JSON.stringify(d), w, clients]); // eslint-disable-line react-hooks/exhaustive-deps
  const errors = draftErrors(d);

  // Après le premier enregistrement d'un nouveau document, la page passe sur ?id= et rouvre l'action demandée.
  useEffect(() => {
    if (!id || (autoOpen !== 'issue' && autoOpen !== 'preview')) return;
    const rec = db().get('invoices', id);
    if (rec) (autoOpen === 'issue' ? setIssuing : setPreview)(rec);
    router.replace(`/factures/fiche?id=${id}`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(then?: 'issue' | 'preview'): Promise<InvoiceRecord | null> {
    const errs = draftErrors(d);
    if (errs.length) {
      toast.error(errs[0]!);
      return null;
    }
    const rec = await saveDraft(db(), savedId, d);
    if (!savedId) {
      router.replace(`/factures/fiche?id=${rec.id}${then ? `&ouvrir=${then}` : ''}`);
      return null;
    }
    return rec;
  }

  function addPiece(pieceId: string) {
    const p = pieces.find((x) => x.id === pieceId);
    if (!p) return;
    const line: DraftLine = {
      label: p.label,
      nature: 'sale',
      qty: 1,
      unitPriceCents: b2b ? p.priceProCents : p.pricePublicCents,
      pieceId: p.id,
      ...(p.realWeightMg ? { weightMg: p.realWeightMg } : {}),
      ...(p.fineness ? { fineness: p.fineness } : {}),
    };
    const blank = d.lines.length === 1 && !d.lines[0]!.label && !d.lines[0]!.unitPriceCents;
    set({ lines: blank ? [line] : [...d.lines, line] });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 content-start gap-5">
        <Card>
          <CardHeader title={`${KIND_LABEL[d.kind]} — brouillon`} description="Sans numéro tant qu’il n’est pas émis. Modifiable librement jusque-là." />
          <CardBody className="@container grid gap-4">
            {!savedId && d.kind !== 'credit_note' && (
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type de document">
                {(['invoice', 'quote', 'deposit'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={d.kind === k} onClick={() => set({ kind: k })}
                    className={cn('border px-3 py-1.5 text-sm', d.kind === k ? 'border-primary bg-primary-soft font-medium' : 'hover:bg-muted')}>{KIND_LABEL[k]}</button>
                ))}
              </div>
            )}
            <div className="grid gap-3 @[34rem]:grid-cols-[1fr_auto_200px] @[34rem]:items-end">
              <Field label="Client">
                <Select value={d.clientId ?? ''} onValueChange={(v) => set({ clientId: v || undefined, depositIds: [] })} placeholder="Choisir un client…" clearable
                  options={clients.map((c) => ({ value: c.id, label: clientName(c), hint: c.kind === 'b2b' ? 'Boutique' : c.email, group: c.kind === 'b2b' ? 'Boutiques' : 'Particuliers' }))} />
              </Field>
              <Button variant="outline" onClick={() => setNewClient(true)}><UserPlus />Nouveau</Button>
              <Field label={d.kind === 'quote' ? 'Valable jusqu’au' : 'Échéance'} hint={d.kind === 'quote' ? 'Par défaut : 30 jours' : d.kind === 'credit_note' ? undefined : `Par défaut : ${w.invoicing?.paymentTermsDays ?? 30} jours`}>
                <DateInput value={d.dueAt ?? ''} onValueChange={(v) => set({ dueAt: v || undefined })} />
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Lignes" description="Chaque ligne est une vente de bijou ou une prestation : l’URSSAF les déclare séparément."
            action={<div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => set({ lines: [...d.lines, { ...EMPTY_LINE }] })}><Plus />Ligne</Button></div>} />
          {/* Disposition des lignes selon la largeur réelle de la carte (iPad paysage : colonne étroite à côté du récapitulatif) */}
          <CardBody className="@container grid gap-3">
            {d.lines.map((l, i) => {
              const p = l.pieceId ? pieces.find((x) => x.id === l.pieceId) : undefined;
              return (
                <div key={i} className="grid gap-2 border p-3 @[26rem]:grid-cols-[1fr_170px] @[42rem]:grid-cols-[1fr_160px_70px_120px_auto]">
                  <div className="grid gap-1">
                    <Input aria-label="Désignation" placeholder="Désignation (ex. Bague jonc or 750, mise à taille…)" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} />
                    {p && <p className="flex items-center gap-2 text-[12px] text-muted-foreground"><Gem className="size-3.5" /><span className="font-mono">{p.ref}</span><MetalBadge metal={p.metal} fineness={p.fineness} /></p>}
                  </div>
                  <NativeSelect aria-label="Nature" value={l.nature} onChange={(e) => setLine(i, { nature: e.target.value as DraftLine['nature'] })} placeholder="Nature…">
                    <option value="sale">{NATURE_LABEL.sale}</option>
                    <option value="service">{NATURE_LABEL.service}</option>
                  </NativeSelect>
                  <Input aria-label="Quantité" inputMode="decimal" className="text-right font-mono" value={String(l.qty).replace('.', ',')}
                    onChange={(e) => setLine(i, { qty: Number(e.target.value.replace(',', '.')) || 0 })} disabled={!!l.pieceId && !p?.seriesQty} />
                  <MoneyInput valueCents={l.unitPriceCents} onChangeCents={(c) => setLine(i, { unitPriceCents: c ?? 0 })} />
                  <div className="flex items-center justify-end gap-1">
                    {assujetti && (
                      <NativeSelect aria-label="TVA" value={String(l.vatRatePct ?? VAT_PARAMS.defaultRatePct)} onChange={(e) => setLine(i, { vatRatePct: Number(e.target.value) })}>
                        {VAT_PARAMS.ratesPct.map((r) => <option key={r} value={r}>{String(r).replace('.', ',')} %</option>)}
                      </NativeSelect>
                    )}
                    <Button size="icon-sm" variant="ghost" aria-label="Retirer la ligne" onClick={() => set({ lines: d.lines.filter((_, j) => j !== i) })}><Trash2 /></Button>
                  </div>
                  {!l.nature && <p className="text-[12px] text-warning @[26rem]:col-span-2 @[42rem]:col-span-5">Choisissez la nature : {NATURE_HINT.sale.toLowerCase()} ou {NATURE_HINT.service.toLowerCase()}.</p>}
                </div>
              );
            })}
            {(d.kind === 'invoice' || d.kind === 'quote') && (
              <div className="max-w-md">
                <Select value="" onValueChange={(v) => v && addPiece(v)} placeholder="Ajouter une pièce du stock…" searchPlaceholder="Référence, désignation…" emptyText="Aucune pièce disponible"
                  options={pieceOptions.filter((o) => !inUse.has(o.value))} searchable />
              </div>
            )}
          </CardBody>
        </Card>

        {deposits.length > 0 && (
          <Card>
            <CardHeader title="Acomptes à déduire" description="Factures d’acompte déjà émises pour ce client." />
            <CardBody className="grid gap-2">
              {deposits.map((x) => (
                <Checkbox key={x.id} checked={(d.depositIds ?? []).includes(x.id)} label={<span><span className="font-mono">{x.number}</span> — {money(totalsOf(x, w).ttcCents)}</span>}
                  onChange={(e) => set({ depositIds: e.target.checked ? [...(d.depositIds ?? []), x.id] : (d.depositIds ?? []).filter((y) => y !== x.id) })} />
              ))}
            </CardBody>
          </Card>
        )}

        <Card>
          <CardBody className="pt-4">
            <Field label="Note (imprimée sur le document)"><Textarea value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Délai de fabrication, conditions particulières…" /></Field>
          </CardBody>
        </Card>
      </div>

      <div className="grid content-start gap-5">
        <Card>
          <CardHeader title="Total" />
          <CardBody className="grid gap-1.5 text-[14px]">
            <Row label="Ventes de bijoux" value={money(totals.bySale.htCents)} />
            <Row label="Prestations" value={money(totals.byService.htCents)} />
            {assujetti && <Row label="TVA" value={money(totals.vatCents)} />}
            <div className="mt-1 flex justify-between border-t pt-2 text-[16px] font-semibold"><span>{assujetti ? 'Total TTC' : 'Total'}</span><span className="font-mono">{money(totals.ttcCents)}</span></div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Mentions" description="Générées selon votre statut et votre régime de TVA." />
          <CardBody className="grid gap-3 text-[13px]">
            {missing.length > 0 && (
              <div className="grid gap-1 border border-warning/40 bg-warning-soft p-3">
                {missing.map((m) => <p key={m} className="flex gap-2"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />{m}</p>)}
                <a href="/reglages?onglet=atelier" className="text-[12.5px] underline">Compléter dans Réglages › Atelier</a>
              </div>
            )}
            <ul className="grid gap-0.5 text-muted-foreground">{mentions.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="text-[12px] italic text-muted-foreground">{disclaimer}</p>
          </CardBody>
        </Card>
        <div className="grid gap-2">
          <Button onClick={async () => {
            const rec = await save('issue');
            if (rec) setIssuing(rec);
          }} disabled={errors.length > 0 || !d.clientId}>Émettre…</Button>
          {(!d.clientId || errors.length > 0) && <p className="text-[12px] text-muted-foreground">{!d.clientId ? 'Choisissez le client pour émettre.' : errors[0]}</p>}
          <Button variant="outline" onClick={async () => {
            const rec = await save();
            if (rec || !savedId) toast.success('Brouillon enregistré');
          }}>Enregistrer le brouillon</Button>
          <Button variant="outline" onClick={async () => {
            const rec = await save('preview');
            if (rec) setPreview(rec);
          }}><Eye />Aperçu PDF</Button>
          {savedId && (
            <Button variant="ghost" className="text-danger" onClick={async () => {
              const before = db().get('invoices', savedId);
              await deleteDraft(db(), savedId);
              router.replace('/factures');
              if (before) toast(`${KIND_LABEL[before.kind]} en brouillon supprimé${before.kind === 'invoice' || before.kind === 'deposit' ? 'e' : ''}`, { duration: 8000, action: { label: 'Annuler', onClick: () => void restoreDraft(db(), before).then(() => router.push(`/factures/fiche?id=${before.id}`)) } });
            }}><Trash2 />Supprimer le brouillon</Button>
          )}
        </div>
      </div>

      <NewClientDialog open={newClient} onOpenChange={setNewClient} onCreated={(cid) => set({ clientId: cid })} />
      {preview && <PdfPreviewDialog rec={preview} open={!!preview} onOpenChange={(v) => !v && setPreview(null)} />}
      {issuing && <IssueDialog rec={issuing} open={!!issuing} onOpenChange={(v) => !v && setIssuing(null)} onIssued={() => router.replace(`/factures/fiche?id=${issuing.id}`)} />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-mono">{value}</span></div>;
}

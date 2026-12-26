'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, FileDown, FileText, Mail, PackageOpen, PenLine, Plus, Receipt, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { consignmentState, type ConsignmentTerms } from '@orfesync/consignment';
import { db } from '@/lib/data';
import { useById, useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { pdfImage, saveDataUrl } from '@/lib/blobs';
import { downloadBlob } from '@/lib/download';
import { refreshPortal } from '@/lib/domain/portal';
import {
  canRestoreCancelledDraft,
  cancelDraft,
  cancelSale,
  consignmentTodo,
  createSettlementInvoice,
  declareSale,
  depositRows,
  removeFromDraft,
  restock,
  restoreCancelledDraft,
  signConsignment,
  startReturn,
  termsLabel,
  updateDraft,
  type DepositRow,
} from '@/lib/domain/consignments';
import { Card, CardBody, CardHeader, EmptyState, KpiCard, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox, DateInput, Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { confirmDialog } from '@/components/ui/confirm';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { MetalBadge, StatusPill } from '@/components/metal';
import { SignaturePad } from '@/components/signature-pad';
import { BlobImage } from '@/components/photo-picker';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';
import { ConsignmentStatusPill, ROW_LABEL, ROW_TONE } from './status';
import { PiecePicker } from './piece-picker';
import { PortalCard } from './portal-card';
import { ShopMailButtons } from './shop-mail';
import { TermsFields } from './depot-prepare';
import { usePortalSync } from './use-portal-sync';
import { useListHref } from '@/lib/url-state';

const fail = (e: unknown) => toast.error((e as Error).message);
type RowFilter = 'tous' | DepositRow['state'];

/** Fiche d'un dépôt : à faire en tête, bon, signature, transferts, portail, ventes déclarées, relevé, règlement. */
export function DepotView({ id }: { id: string }) {
  usePortalSync();
  const router = useRouter();
  const listHref = useListHref('/confies');
  const c = useRecord('consignments', id);
  const shop = useRecord('clients', c?.shopId);
  const settlement = useRecord('invoices', c?.settlementInvoiceId);
  const pieces = useById('pieces');
  const blobs = useTable('blobs');
  const w = useWorkshop();
  const today = localToday();
  const [picker, setPicker] = useState(false);
  const [catalogMail, setCatalogMail] = useState(false);
  const [signing, setSigning] = useState(false);
  const [selling, setSelling] = useState<DepositRow | null>(null);
  const [includeMissing, setIncludeMissing] = useState(false);
  const [rowFilter, setRowFilter] = useUrlParam<RowFilter>('etat', 'tous');
  const [q, setQ] = useState('');

  const rows = useMemo(() => (c ? depositRows(c, pieces) : []), [c, pieces]);
  const st = useMemo(() => (c ? consignmentState(c, c.declarations, c.returnedIds, c.missingIds, today) : null), [c, today]);
  const addenda = useMemo(() => [...new Set(rows.map((r) => r.addendum))].filter((a) => a > 0).sort((a, b) => a - b), [rows]);

  if (!c || !st) {
    return (
      <Card>
        <EmptyState title="Dépôt introuvable" action={<Button asChild variant="outline"><Link href={listHref}>Retour aux confiés</Link></Button>} />
      </Card>
    );
  }

  // PDF : JPEG ou PNG seulement (vignettes WebP converties à la volée)
  const photos = async () => Object.fromEntries(await Promise.all(rows.map(async (r) => {
    const b = blobs.find((x) => x.id === r.piece?.photoBlobIds[0]);
    return [r.pieceId, await pdfImage(b?.thumb || b?.data || undefined)] as const;
  })));
  const signatureData = () => blobs.find((b) => b.id === c.signature?.blobId)?.data;

  async function bonBlob(addendum?: number) {
    const { depositPdf } = await import('./pdf');
    return depositPdf({ c: c!, shop, workshop: w, rows, photos: await photos(), addendum, signature: signatureData() });
  }
  async function statementBlob() {
    const { statementPdf } = await import('./pdf');
    return statementPdf({ c: c!, shop, workshop: w, rows, photos: await photos() });
  }
  async function pdfBon(addendum?: number) {
    downloadBlob(`${addendum ? `avenant-${addendum}-` : 'bon-'}${c!.number}.pdf`, await bonBlob(addendum));
  }
  async function pdfStatement() {
    downloadBlob(`releve-${c!.number}.pdf`, await statementBlob());
  }
  async function prepareReturn() {
    await startReturn(db(), c!.id);
    void refreshPortal(db(), c!.id);
    router.push(`/confies/retour?id=${c!.id}`);
  }
  async function settle() {
    const inv = await createSettlementInvoice(db(), c!.id, { includeMissing }).catch(fail);
    if (inv) { toast.success('Brouillon de facture créé'); router.push(`/factures/fiche?id=${inv}`); }
  }
  async function askCancelSale(r: DepositRow) {
    const ok = await confirmDialog({
      title: 'Annuler cette vente ?',
      description: `${r.piece?.label ?? r.ref} (${r.ref}) revient « en boutique » : un contre-mouvement annule la sortie du stock et la ligne du livre de police. Rien n’est effacé.`,
      confirmLabel: 'Annuler la vente',
      cancelLabel: 'Garder la vente',
    });
    if (!ok) return;
    await cancelSale(db(), c!.id, r.pieceId).catch(fail);
    void refreshPortal(db(), c!.id);
  }
  async function askCancelDraft() {
    const ok = await confirmDialog({
      title: 'Annuler ce brouillon de dépôt ?',
      description: 'Aucune pièce n’a quitté l’atelier. Le dépôt reste visible dans « Clos », marqué annulé ; vous pourrez le rétablir en brouillon depuis sa fiche.',
      confirmLabel: 'Annuler le brouillon',
      cancelLabel: 'Garder',
    });
    if (!ok) return;
    const depotId = c!.id;
    try {
      await cancelDraft(db(), depotId);
    } catch (e) {
      return fail(e);
    }
    router.push(listHref);
    toast(`Brouillon ${c!.number} annulé`, {
      duration: 8000,
      action: { label: 'Annuler', onClick: () => void restoreCancelledDraft(db(), depotId).then(() => router.push(`/confies/depot?id=${depotId}`)).catch(fail) },
    });
  }
  async function restoreDraftNow() {
    try {
      await restoreCancelledDraft(db(), c!.id);
      toast.success('Brouillon rétabli : vous pouvez le compléter et le faire signer.');
    } catch (e) {
      fail(e);
    }
  }
  async function removeRow(pieceId: string) {
    const before = c!.pieces.map((p) => p.pieceId);
    try {
      await removeFromDraft(db(), c!.id, pieceId);
      toast('Pièce retirée du brouillon', { duration: 8000, action: { label: 'Annuler', onClick: () => void updateDraft(db(), c!.id, { pieceIds: before }).catch(fail) } });
    } catch (e) {
      fail(e);
    }
  }

  const editable = c.status === 'draft';
  const open = c.status === 'active';
  const hasInvoice = !!settlement && !settlement.deletedAt && settlement.status !== 'cancelled';
  const todo = consignmentTodo(c, st, hasInvoice);

  // Pièces : filtre par état (URL ?etat=) et recherche locale, compteurs sur toute la liste.
  const stateCount = (k: DepositRow['state']) => rows.filter((r) => r.state === k).length;
  const stateOptions = (['deposit', 'sold', 'returned', 'missing'] as const).filter((k) => stateCount(k) > 0);
  const showRowFilters = !editable && rows.length > 6 && stateOptions.length > 1;
  const visibleRows = rows.filter((r) => (!showRowFilters || rowFilter === 'tous' || r.state === rowFilter) && matches(`${r.ref} ${r.piece?.label ?? ''}`, q));

  const settlementCard = c.status === 'closed' && (
    <Card className={cn(todo?.kind === 'to_invoice' && 'border-warning/50')}>
      <CardHeader title={todo?.kind === 'to_invoice' ? 'À faire : facturer la boutique' : 'Règlement'} icon={<Receipt />} description={`${st.sold.length} vendue(s) → ${money(st.dueCents)} au prix net${c.missingIds.length ? ` · ${c.missingIds.length} manquante(s)` : ''}`} />
      <CardBody className="space-y-3">
        {hasInvoice && (
          <Button asChild variant="outline"><Link href={`/factures/fiche?id=${c.settlementInvoiceId}`}><Receipt /> Ouvrir la facture de règlement</Link></Button>
        )}
        {!hasInvoice && (
          <>
            {c.missingIds.length > 0 && <Checkbox checked={includeMissing} onChange={(e) => setIncludeMissing(e.target.checked)} label="Facturer aussi les pièces manquantes au prix net" />}
            <Button disabled={!st.sold.length && !(includeMissing && c.missingIds.length)} onClick={settle}><Receipt /> Préparer la facture de règlement</Button>
            <p className="text-[12.5px] text-muted-foreground">Brouillon au prix net, une ligne par pièce ; vous l’émettez depuis Factures.</p>
          </>
        )}
        {c.unexpectedRefs?.length ? <p className="text-[12.5px] text-warning">Scans hors dépôt au retour : {c.unexpectedRefs.join(', ')}</p> : null}
      </CardBody>
    </Card>
  );

  return (
    <div className="space-y-5">
      <Link href={listHref} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Confiés</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">Dépôt <span className="font-mono text-[0.8em]">{c.number}</span> <ConsignmentStatusPill status={c.status} /></span>}
        description={<>{shop ? <Link href={`/clients/fiche?id=${shop.id}`} className="hover:underline">{shop.name}</Link> : 'Boutique'} · {termsLabel(c.terms)} · du {fmtDate(c.startDate)} au {fmtDate(c.dueDate)}</>}
        actions={
          <>
            <Button variant="outline" onClick={() => pdfBon()}><FileDown /> Bon de dépôt</Button>
            {c.status !== 'draft' && <Button variant="outline" onClick={pdfStatement}><FileText /> Relevé</Button>}
            {c.status !== 'draft' && c.status !== 'cancelled' && <ShopMailButtons c={c} shop={shop} st={st} pieceCount={rows.length} statementPdf={statementBlob} />}
          </>
        }
      />

      {c.status === 'cancelled' && canRestoreCancelledDraft(db(), c) && (
        <div className="flex flex-wrap items-center gap-3 border bg-surface px-4 py-3">
          <p className="min-w-0 flex-1 text-[14px]"><strong>Brouillon annulé</strong> : il n’a jamais été remis à la boutique, aucune pièce n’a quitté l’atelier. Vous pouvez le rétablir tel quel.</p>
          <Button variant="outline" onClick={restoreDraftNow}><Undo2 /> Rétablir le brouillon</Button>
        </div>
      )}

      {/* À faire en tête (docs/13_ERGONOMIE.md §5) : une phrase, le bouton qui règle. */}
      {todo && todo.kind !== 'to_invoice' && (
        <div className={cn('flex flex-wrap items-center gap-3 border px-4 py-3', todo.tone === 'danger' ? 'border-danger/40 bg-danger-soft/50' : todo.tone === 'warning' ? 'border-warning/40 bg-warning-soft/50' : 'bg-surface')}>
          <AlertTriangle className={cn('size-4 shrink-0', todo.tone === 'danger' ? 'text-danger' : todo.tone === 'warning' ? 'text-warning' : 'text-primary')} />
          <p className="min-w-0 flex-1 text-[14px]">
            {todo.kind === 'overdue' && <><strong>Échu depuis {-st.daysToDue} j</strong> : {st.onDeposit.length} pièce{st.onDeposit.length > 1 ? 's' : ''} encore en boutique ({money(st.valuePublicCents)}). Récupérez le lot ou prolongez avec la boutique.</>}
            {todo.kind === 'due_soon' && <><strong>Échéance {st.daysToDue === 0 ? 'aujourd’hui' : `dans ${st.daysToDue} j`}</strong> ({fmtDate(c.dueDate, 'd MMMM')}) : préparez le retour, ou envoyez un rappel à la boutique.</>}
            {todo.kind === 'returning' && <><strong>Retour commencé</strong> : terminez l’inventaire pour remettre les invendus en stock et clore le dépôt.</>}
            {todo.kind === 'draft' && (rows.length ? <><strong>Brouillon</strong> : faites signer le bon, les {rows.length} pièce{rows.length > 1 ? 's' : ''} partiront alors à la boutique.</> : <><strong>Brouillon vide</strong> : ajoutez les pièces à déposer.</>)}
            {todo.kind === 'no_portal' && <><strong>Catalogue pas encore envoyé</strong> : la boutique voit vos pièces en photos, avec leurs prix, et indique ses ventes d’un geste.</>}
          </p>
          <div className="flex flex-wrap gap-2">
            {(todo.kind === 'overdue' || todo.kind === 'due_soon') && <Button onClick={prepareReturn}><Undo2 /> Préparer le retour</Button>}
            {todo.kind === 'returning' && <Button asChild><Link href={`/confies/retour?id=${c.id}`}><Undo2 /> Continuer le retour</Link></Button>}
            {todo.kind === 'draft' && (rows.length ? <Button onClick={() => setSigning(true)}><PenLine /> Faire signer et remettre</Button> : <Button onClick={() => setPicker(true)}><Plus /> Ajouter des pièces</Button>)}
            {todo.kind === 'draft' && <Button variant="ghost" onClick={askCancelDraft}>Annuler le brouillon</Button>}
            {todo.kind === 'no_portal' && <Button variant="outline" onClick={() => setCatalogMail(true)}><Mail /> Envoyer le catalogue</Button>}
          </div>
        </div>
      )}
      {todo?.kind === 'to_invoice' && settlementCard}

      {c.status !== 'draft' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiCard icon={<PackageOpen />} label="En boutique" value={st.onDeposit.length} hint={money(st.valuePublicCents) + ' public'} />
          <KpiCard icon={<Receipt />} label="Vendues" value={st.sold.length} hint={`${money(st.dueCents)} dû au prix net`} />
          <KpiCard icon={<Undo2 />} label="Revenues" value={st.returned.length} hint={st.missing.length ? `${st.missing.length} manquante(s)` : undefined} />
          <KpiCard icon={<FileText />} label={st.daysToDue < 0 ? 'Échu depuis' : 'Échéance dans'} value={`${Math.abs(st.daysToDue)} j`} tone={open && st.daysToDue <= 14 ? 'danger' : undefined} />
        </div>
      )}

      {/* Deux colonnes seulement quand la liste des pièces garde une ligne par pièce (≥ xl) ; iPad : pièces en pleine largeur, cartes d'action en dessous sur deux colonnes en paysage. */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Pièces"
            description={`${rows.length} pièce${rows.length > 1 ? 's' : ''} · ${money(rows.reduce((n, r) => n + r.pricePublicCents, 0))} public · ${money(rows.reduce((n, r) => n + r.netCents, 0))} net`}
            action={(editable || open) && <Button size="sm" variant="outline" onClick={() => setPicker(true)}><Plus /> {open ? 'Réassort' : 'Ajouter'}</Button>}
          />
          {(showRowFilters || rows.length > 12) && (
            <div className="space-y-2 border-t px-5 py-3">
              {showRowFilters && (
                <FilterChips label="État des pièces" value={rowFilter} onChange={setRowFilter} options={[
                  { value: 'tous', label: 'Toutes', count: rows.length },
                  ...stateOptions.map((k) => ({ value: k, label: ROW_LABEL[k], count: stateCount(k), ...(k === 'missing' ? { tone: 'danger' as const } : {}) })),
                ]} />
              )}
              {rows.length > 12 && <SearchInput value={q} onChange={setQ} placeholder="Référence ou désignation…" />}
            </div>
          )}
          <CardBody className="divide-y border-t p-0">
            {rows.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">Aucune pièce : ajoutez-en avant de faire signer.</p>}
            {rows.length > 0 && visibleRows.length === 0 && (
              <div className="p-5 text-center text-sm text-muted-foreground">
                Aucune pièce dans ce filtre. <Button size="sm" variant="link" onClick={() => { setQ(''); setRowFilter('tous'); }}>Effacer les filtres</Button>
              </div>
            )}
            {visibleRows.map((r) => (
              <div key={r.pieceId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
                <BlobImage id={r.piece?.photoBlobIds[0]} thumb className="size-10 shrink-0 border object-cover" />
                <div className="min-w-[min(100%,14rem)] flex-1">
                  <p className="truncate text-sm font-medium">{r.piece ? <Link href={`/pieces/fiche?id=${r.pieceId}`} className="hover:underline">{r.piece.label}</Link> : r.ref}</p>
                  <p className="font-mono text-[12px] text-muted-foreground">
                    {r.ref}{r.addendum > 0 ? ` · avenant ${r.addendum}` : ''}
                    {r.declaration ? ` · déclarée le ${fmtDate(r.declaration.at)} (${r.declaration.source === 'portal' ? 'portail' : r.declaration.source === 'return' ? 'au retour' : 'relevé'})` : ''}
                  </p>
                </div>
                <MetalBadge metal={r.piece?.metal} fineness={r.piece?.fineness} />
                <div className="w-24 text-right font-mono text-[13px]">
                  <p>{money(r.pricePublicCents)}</p>
                  <p className="text-[11.5px] text-muted-foreground">net {money(r.netCents)}</p>
                </div>
                <StatusPill tone={ROW_TONE[r.state]} className="w-24 justify-center">{ROW_LABEL[r.state]}</StatusPill>
                <div className="w-28 text-right">
                  {editable && <Button size="icon-sm" variant="ghost" aria-label="Retirer du brouillon" onClick={() => removeRow(r.pieceId)}><Trash2 /></Button>}
                  {open && r.state === 'deposit' && <Button size="sm" variant="outline" onClick={() => setSelling(r)}>Vendue</Button>}
                  {(open || c.status === 'returning') && r.state === 'sold' && (
                    <Button size="sm" variant="ghost" onClick={() => askCancelSale(r)}>Annuler</Button>
                  )}
                </div>
              </div>
            ))}
          </CardBody>
        </Card>

        <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0 xl:block xl:space-y-5">
          {editable && <DraftCard id={c.id} terms={c.terms} startDate={c.startDate} dueDate={c.dueDate} conditions={c.conditions ?? ''} />}
          {(open || c.status === 'returning') && <PortalCard c={c} shop={shop} st={st} pieceCount={rows.length} depositPdf={() => bonBlob()} mailOpen={catalogMail} onMailOpenChange={setCatalogMail} />}
          {open && todo?.kind !== 'overdue' && todo?.kind !== 'due_soon' && (
            <Card>
              <CardHeader title="Fin du dépôt" icon={<Undo2 />} description="À l’échéance (ou avant), récupérez le lot : scan des pièces revenues, rapprochement avec les ventes." />
              <CardBody>
                <Button variant="outline" onClick={prepareReturn}>Préparer le retour</Button>
              </CardBody>
            </Card>
          )}
          {todo?.kind !== 'to_invoice' && settlementCard}
          {(c.signature || addenda.length > 0 || c.conditions) && c.status !== 'draft' && (
            <Card>
              <CardHeader title="Documents" icon={<FileText />} />
              <CardBody className="space-y-2 text-[13px]">
                {c.signature && <p>Bon signé par <strong>{c.signature.by || '—'}</strong> le {fmtDate(c.signature.signedAt)}{c.signature.blobId ? '' : ' (signature papier)'}.</p>}
                {addenda.map((a) => <Button key={a} size="sm" variant="ghost" onClick={() => pdfBon(a)}><FileDown /> Avenant n° {a}</Button>)}
                {c.conditions && <p className="whitespace-pre-wrap text-muted-foreground">{c.conditions}</p>}
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      <PiecePicker
        open={picker}
        onOpenChange={setPicker}
        exclude={c.pieces.map((p) => p.pieceId)}
        title={open ? 'Réassort' : 'Ajouter des pièces'}
        onPick={async (ids) => {
          try {
            if (editable) await updateDraft(db(), c.id, { pieceIds: [...c.pieces.map((p) => p.pieceId), ...ids] });
            else {
              await restock(db(), c.id, ids);
              toast.success(`Avenant créé : ${ids.length} pièce(s) remise(s) à la boutique`);
              void refreshPortal(db(), c.id);
            }
          } catch (e) {
            fail(e);
          }
        }}
      />
      <SignDialog open={signing} onOpenChange={setSigning} onSign={async (by, dataUrl) => {
        const store = db();
        const blobId = dataUrl ? await saveDataUrl(store, dataUrl, `signature-${c.number}.png`) : undefined;
        await signConsignment(store, c.id, { by, blobId });
        toast.success('Dépôt remis : les pièces sont en boutique');
      }} />
      <SaleDialog row={selling} startDate={c.startDate} onClose={() => setSelling(null)} onConfirm={async (date) => {
        await declareSale(db(), c.id, selling!.pieceId, date);
        toast.success('Vente enregistrée');
        void refreshPortal(db(), c.id);
      }} />
    </div>
  );
}

function DraftCard({ id, terms: t0, startDate: s0, dueDate: d0, conditions: c0 }: { id: string; terms: ConsignmentTerms; startDate: string; dueDate: string; conditions: string }) {
  const [terms, setTerms] = useState(t0);
  const [startDate, setStart] = useState(s0);
  const [dueDate, setDue] = useState(d0);
  const [conditions, setConditions] = useState(c0);
  const dirty = JSON.stringify([terms, startDate, dueDate, conditions]) !== JSON.stringify([t0, s0, d0, c0]);
  return (
    <Card>
      <CardHeader title="Conditions" />
      <CardBody className="@container space-y-3">
        <TermsFields terms={terms} onChange={setTerms} />
        <div className="grid gap-3 @[24rem]:grid-cols-2">
          <Field label="Date de dépôt"><DateInput value={startDate} onValueChange={(v) => v && setStart(v)} clearable={false} /></Field>
          <Field label="Échéance"><DateInput value={dueDate} onValueChange={(v) => v && setDue(v)} min={startDate} clearable={false} /></Field>
        </div>
        <Field label="Conditions"><Textarea rows={4} value={conditions} onChange={(e) => setConditions(e.target.value)} /></Field>
        <Button size="sm" variant="outline" disabled={!dirty} onClick={async () => { await updateDraft(db(), id, { terms, startDate, dueDate, conditions }).catch(fail); toast.success('Conditions enregistrées'); }}>Enregistrer</Button>
      </CardBody>
    </Card>
  );
}

function SignDialog({ open, onOpenChange, onSign }: { open: boolean; onOpenChange: (v: boolean) => void; onSign: (by: string, dataUrl: string | null) => Promise<void> }) {
  const [by, setBy] = useState('');
  const [sig, setSig] = useState<string | null>(null);
  const [paper, setPaper] = useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Signature du bon de dépôt" description="La personne de la boutique signe à l’écran ; ou cochez « signé sur papier ».">
        <div className="space-y-3">
          <Field label="Nom de la personne qui reçoit le lot"><Input value={by} onChange={(e) => setBy(e.target.value)} autoFocus /></Field>
          {!paper && <SignaturePad onChange={setSig} />}
          <Checkbox checked={paper} onChange={(e) => setPaper(e.target.checked)} label="Bon signé sur papier (pas de signature à l’écran)" />
          <p className="text-[12.5px] text-muted-foreground">Valider transfère chaque pièce de l’atelier vers l’emplacement de la boutique.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button disabled={!by.trim() || (!paper && !sig)} onClick={async () => {
              try {
                await onSign(by, paper ? null : sig);
                onOpenChange(false);
              } catch (e) {
                fail(e);
              }
            }}>Valider la remise</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SaleDialog({ row, startDate, onClose, onConfirm }: { row: DepositRow | null; startDate: string; onClose: () => void; onConfirm: (date: string) => Promise<void> }) {
  const [date, setDate] = useState(localToday());
  return (
    <Dialog open={!!row} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title="Vente en boutique" description={row ? `${row.piece?.label ?? ''} (${row.ref}) — ${money(row.pricePublicCents)} public, ${money(row.netCents)} net pour vous.` : ''}>
        <div className="space-y-3">
          <Field label="Vendue le"><DateInput value={date} onValueChange={(v) => v && setDate(v)} min={startDate} max={localToday()} clearable={false} /></Field>
          <p className={cn('text-[12.5px] text-muted-foreground')}>La pièce sort du stock (vente) et entre au livre de police si elle est en métal précieux.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>Annuler</Button>
            <Button onClick={async () => { try { await onConfirm(date); onClose(); } catch (e) { fail(e); } }}>Enregistrer la vente</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

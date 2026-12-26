'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, BarChart3, FileDown, Loader2, MoreHorizontal, Package, Plus, Receipt, ShoppingBag, Trash2, Undo2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import type { Fair } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { FAIR_STATUS_LABEL, deleteFair, fairDeleteBlock, fairPieceIds, fairReport, packPieces, unpackPiece, updateFair, validateFairReturn } from '@/lib/domain/fairs';
import { PAYMENT_LABEL } from '@/lib/domain/pos';
import { Card, CardBody, CardHeader, EmptyState, KpiCard, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { DateInput, Field, Input, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter, Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { useRouter } from 'next/navigation';
import { MetalBadge, MoneyInput, StatusPill } from '@/components/metal';
import { BlobImage } from '@/components/photo-picker';
import { downloadBlob } from '@/lib/download';
import { cn, fmtDate, money, today as localToday } from '@/lib/utils';
import { daysBetween } from '@orfesync/consignment';
import { confirmDialog } from '@/components/ui/confirm';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useListHref } from '@/lib/url-state';
import { PiecePicker } from '@/features/consignment/piece-picker';
import { ScanChecklist, useScanList } from '@/features/consignment/scan-list';
import { TicketRow } from '@/features/pos/ticket-row';
import { isShared, unsettledPartners } from '@/lib/domain/stand';
import { FeeSplitSelect, StandCard } from './stand-card';

/** Stand partagé : relevés non réglés → confirmation avant de clore (docs/14_STAND_PARTAGE.md §7). */
async function confirmUnsettled(fair: Fair): Promise<boolean> {
  const open = unsettledPartners(db(), fair);
  if (!open.length) return true;
  return confirmDialog({
    title: `${open.length > 1 ? `${open.length} relevés de stand ne sont pas réglés` : 'Un relevé de stand n’est pas réglé'}. Clore quand même ?`,
    description: `${open.map((p) => p.name).join(', ')}. Vous pourrez encore marquer les relevés réglés depuis la fiche du salon clos.`,
    confirmLabel: 'Clore quand même',
    cancelLabel: 'Revoir les comptes',
  });
}

const fail = (e: unknown) => toast.error((e as Error).message);

/** Fiche salon : lot, frais, caisse, retour, bilan. */
export function FairView({ id }: { id: string }) {
  const f = useRecord('fairs', id);
  const movements = useTable('movements');
  const pieces = useById('pieces');
  const models = useById('models');
  const sales = useTable('posSales');
  const [picker, setPicker] = useState(false);
  const [editing, setEditing] = useState(false);
  const [returning, setReturning] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [lotQ, setLotQ] = useState('');
  const listHref = useListHref('/salons');
  const router = useRouter();
  const today = localToday();

  const lotIds = useMemo(() => (f ? fairPieceIds(db(), f) : []), [f, movements]); // eslint-disable-line react-hooks/exhaustive-deps
  const report = useMemo(() => (f ? fairReport(db(), f) : null), [f, sales, pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const tickets = useMemo(() => sales.filter((s) => s.fairId === id && !s.deletedAt).sort((a, b) => b.at.localeCompare(a.at)), [sales, id]);
  const cancelledCount = tickets.filter((t) => t.cancelledAt).length;

  if (!f || !report) return <Card><EmptyState title="Salon introuvable" action={<Button asChild variant="outline"><Link href={listHref}>Salons</Link></Button>} /></Card>;
  const closed = f.status === 'closed';
  const lot = lotIds.map((pid) => pieces.get(pid)).filter((p) => !!p);
  const feesTotal = f.fees.reduce((n, x) => n + x.amountCents, 0);
  const shared = isShared(f);
  const ended = !closed && f.endDate < today;
  const running = !closed && !ended && f.startDate <= today;
  const inDays = daysBetween(today, f.startDate);
  const shownLot = lot.filter((p) => matches(`${p.ref} ${p.label}`, lotQ));
  const closeEmpty = async () => {
    if (!(await confirmUnsettled(f))) return;
    await validateFairReturn(db(), f.id, { returned: [], missing: [] }).then(() => toast.success('Salon clos')).catch(fail);
  };
  const removeFair = async () => {
    const block = fairDeleteBlock(db(), f);
    if (block) return void toast.error(`Impossible de supprimer ce salon : ${block}.`, { duration: 10_000 });
    const snapshot = f;
    await deleteFair(db(), snapshot).catch(fail);
    toast(`Salon « ${snapshot.name} » supprimé`, { duration: 8000, action: { label: 'Annuler', onClick: () => void deleteFair(db(), snapshot, true).catch(fail) } });
    router.push(listHref);
  };
  const downloadReport = async () => {
    setPdfBusy(true);
    try {
      const { renderFairPdf } = await import('./fair-pdf');
      const modelNames = Object.fromEntries(Object.keys(report.byModel).map((m) => [m, models.get(m)?.name ?? 'Modèle']));
      const blob = await renderFairPdf({ fair: f, report, modelNames, tickets: [...tickets].reverse(), lotCount: lot.length });
      downloadBlob(`bilan-${(f.number ?? f.name).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`, blob);
    } catch (e) {
      fail(e);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link href={listHref} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Salons</Link>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{f.name} <StatusPill tone={closed ? 'success' : f.status === 'running' ? 'primary' : 'neutral'}>{FAIR_STATUS_LABEL[f.status]}</StatusPill></span>}
        description={`${fmtDate(f.startDate)}${f.endDate !== f.startDate ? ` → ${fmtDate(f.endDate)}` : ''}${f.place ? ` · ${f.place}` : ''}${f.number ? ` · ${f.number}` : ''}`}
        actions={
          <>
            <Button variant="outline" onClick={downloadReport} disabled={pdfBusy}>{pdfBusy ? <Loader2 className="animate-spin" /> : <FileDown />} Bilan PDF</Button>
            {!closed && <Button variant="outline" onClick={() => setEditing(true)}>Modifier</Button>}
            {!closed && <Button asChild><Link href={`/salons/caisse?id=${f.id}`}><ShoppingBag /> Ouvrir la caisse</Link></Button>}
            <Menu>
              <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Plus d’actions"><MoreHorizontal /></Button></MenuTrigger>
              <MenuContent>
                <MenuItem className="text-danger" onSelect={() => void removeFair()}><Trash2 />Supprimer le salon</MenuItem>
              </MenuContent>
            </Menu>
          </>
        }
      />
      {/* À faire en tête (docs/13_ERGONOMIE.md §5). */}
      {!closed && !returning && (ended || running || lot.length === 0) && (
        <div className={cn('flex flex-wrap items-center gap-3 border px-4 py-3', ended ? 'border-danger/40 bg-danger-soft/50' : lot.length === 0 ? 'border-warning/40 bg-warning-soft/50' : 'border-primary/30 bg-primary-soft/40')}>
          <p className="min-w-0 flex-1 text-[14px]">
            {ended ? (lot.length > 0
              ? <><strong>Salon terminé</strong> : {lot.length} pièce{lot.length > 1 ? 's' : ''} encore au salon. Faites l’inventaire de retour pour les remettre en stock.</>
              : <><strong>Salon terminé</strong> : plus aucune pièce au salon, il ne reste qu’à le clore.</>)
            : running ? <><strong>Salon en cours</strong> : {lot.length} pièce{lot.length > 1 ? 's' : ''} sur place, {report.count} vendue{report.count > 1 ? 's' : ''} ({money(report.revenueCents)}).</>
            : <><strong>Lot à préparer</strong>{inDays > 0 ? <> : le salon commence {inDays === 1 ? 'demain' : `dans ${inDays} jours`}.</> : '.'} Scannez ou choisissez les pièces à emporter.</>}
          </p>
          {ended && lot.length > 0 && <Button onClick={() => setReturning(true)}><Undo2 /> Faire l’inventaire de retour</Button>}
          {ended && lot.length === 0 && <Button onClick={closeEmpty}>Clore le salon</Button>}
          {running && <Button asChild size="lg"><Link href={`/salons/caisse?id=${f.id}`}><ShoppingBag /> Ouvrir la caisse</Link></Button>}
          {!ended && !running && lot.length === 0 && <Button onClick={() => setPicker(true)}><Plus /> Préparer le lot</Button>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiCard icon={<Wallet />} label="Chiffre d’affaires" value={money(report.revenueCents)} hint={`${report.count} pièce(s) · panier moyen ${money(report.averageCents)}`} />
        <KpiCard icon={<Receipt />} label={shared ? 'Ma part des frais' : 'Frais'} value={money(report.feesCents)} hint={shared ? `sur ${money(feesTotal)} de frais du stand` : undefined} />
        <KpiCard icon={<BarChart3 />} label="Marge" value={money(report.marginCents)} hint={report.missingCost.length ? `${report.missingCost.length} pièce(s) sans coût de revient` : 'CA − frais − coût de revient'} />
        <KpiCard icon={<Package />} label="Dans le lot" value={lot.length} hint={money(lot.reduce((n, p) => n + p.pricePublicCents, 0)) + ' public'} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          {returning && !closed ? (
            <FairReturn fair={f} lotIds={lotIds} onDone={() => setReturning(false)} />
          ) : (
            <Card>
              <CardHeader title="Lot emporté" icon={<Package />} description={lot.length ? `${lot.length} pièce${lot.length > 1 ? 's' : ''} au salon · ${money(lot.reduce((n, p) => n + p.pricePublicCents, 0))} public` : 'Pièces actuellement à l’emplacement du salon.'} action={!closed && <Button size="sm" variant="outline" onClick={() => setPicker(true)}><Plus /> Ajouter</Button>} />
              {lot.length > 12 && <div className="border-t px-5 py-3"><SearchInput value={lotQ} onChange={setLotQ} placeholder="Chercher dans le lot…" /></div>}
              <CardBody className="divide-y border-t p-0">
                {lot.length > 0 && shownLot.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">Aucune pièce du lot ne correspond.</p>}
                {lot.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">{closed ? 'Toutes les pièces sont revenues.' : 'Préparez le lot : scannez ou choisissez les pièces à emporter.'}</p>}
                {shownLot.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 px-5 py-2">
                    <BlobImage id={p.photoBlobIds[0]} thumb className="size-9 shrink-0 border object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{p.label}</p>
                      <p className="font-mono text-[12px] text-muted-foreground">{p.ref}</p>
                    </div>
                    <MetalBadge metal={p.metal} fineness={p.fineness} className="max-sm:hidden" />
                    <span className="shrink-0 text-right font-mono text-[13px] sm:w-20">{money(p.pricePublicCents)}</span>
                    {!closed && <Button size="icon-sm" variant="ghost" aria-label="Retirer du lot" onClick={() => unpackPiece(db(), f.id, p.id).catch(fail)}><Undo2 /></Button>}
                  </div>
                ))}
              </CardBody>
              {!closed && lot.length > 0 && (
                <CardBody className="border-t pt-4">
                  <Button variant="outline" onClick={() => setReturning(true)}><Undo2 /> Faire l’inventaire de retour</Button>
                </CardBody>
              )}
            </Card>
          )}
          <Card>
            <CardHeader title="Tickets" icon={<Receipt />} description={`${tickets.length - cancelledCount} ticket(s)${cancelledCount ? ` · ${cancelledCount} annulé(s)` : ''}`} />
            <CardBody className="divide-y p-0">
              {tickets.length === 0 && <p className="p-5 text-center text-sm text-muted-foreground">Aucune vente pour l’instant.</p>}
              {tickets.map((t) => <TicketRow key={t.id} ticket={t} />)}
            </CardBody>
          </Card>
        </div>
        <div className="space-y-5">
          <StandCard fair={f} />
          <FeesCard fair={f} />
          <Card>
            <CardHeader title="Bilan" icon={<BarChart3 />} />
            <CardBody className="space-y-3 text-[13.5px]">
              {report.count === 0 ? <p className="text-muted-foreground">Le bilan se remplit avec les ventes en caisse.</p> : (
                <>
                  <div>
                    <p className="mb-1 font-medium">Par mode de paiement</p>
                    {Object.entries(report.byMethod).map(([m, v]) => (
                      <p key={m} className="flex justify-between"><span>{PAYMENT_LABEL[m as keyof typeof PAYMENT_LABEL]} ({v!.count})</span><span className="font-mono">{money(v!.revenueCents)}</span></p>
                    ))}
                  </div>
                  {Object.keys(report.byModel).length > 0 && (
                    <div>
                      <p className="mb-1 font-medium">Par modèle</p>
                      {Object.entries(report.byModel).sort((a, b) => b[1].revenueCents - a[1].revenueCents).map(([m, v]) => (
                        <p key={m} className="flex justify-between gap-3"><span className="truncate">{models.get(m)?.name ?? 'Modèle'} ({v.count})</span><span className="font-mono">{money(v.revenueCents)}</span></p>
                      ))}
                    </div>
                  )}
                  {report.missingCost.length > 0 && <p className="flex gap-2 text-[12.5px] text-warning"><AlertTriangle className="size-4 shrink-0" /> Coût de revient inconnu pour {report.missingCost.length} pièce(s) : la marge est surestimée.</p>}
                </>
              )}
              {closed && (f.missingIds?.length ?? 0) > 0 && <p className="text-[12.5px] text-danger">{f.missingIds!.length} pièce(s) manquante(s) au retour.</p>}
            </CardBody>
          </Card>
        </div>
      </div>
      <PiecePicker open={picker} onOpenChange={setPicker} exclude={lotIds} title="Préparer le lot" onPick={async (ids) => { await packPieces(db(), f.id, ids).catch(fail); }} />
      <EditFairDialog fair={f} open={editing} onOpenChange={setEditing} />
    </div>
  );
}

function FeesCard({ fair }: { fair: Fair }) {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState<number | undefined>();
  const closed = fair.status === 'closed';
  return (
    <Card>
      <CardHeader title="Frais" icon={<Receipt />} description={isShared(fair) ? 'Partagés entre les créatrices du stand, sauf ceux à votre charge seule.' : 'Emplacement, transport, repas… (repris dans le bilan).'} />
      <CardBody className="space-y-2">
        {fair.fees.map((x, i) => (
          <div key={i} className="flex items-center gap-2 text-[13.5px]">
            <span className="min-w-0 flex-1 truncate">{x.label}</span>
            {isShared(fair) && <FeeSplitSelect fair={fair} index={i} />}
            <span className="font-mono">{money(x.amountCents)}</span>
            {!closed && <Button size="icon-sm" variant="ghost" aria-label="Supprimer" onClick={async () => {
              const before = fair.fees;
              await updateFair(db(), fair.id, { fees: before.filter((_, j) => j !== i) }).catch(fail);
              toast(`Frais « ${x.label} » supprimé`, { duration: 8000, action: { label: 'Annuler', onClick: () => void updateFair(db(), fair.id, { fees: before }).catch(fail) } });
            }}><Trash2 /></Button>}
          </div>
        ))}
        {!closed && (
          <form className="flex gap-2 pt-1" onSubmit={async (e) => {
            e.preventDefault();
            if (!label.trim() || !amount) return;
            await updateFair(db(), fair.id, { fees: [...fair.fees, { label: label.trim(), amountCents: amount }] }).catch(fail);
            setLabel('');
            setAmount(undefined);
          }}>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Emplacement" className="flex-1" />
            <MoneyInput valueCents={amount} onChangeCents={setAmount} className="w-28" />
            <Button type="submit" variant="outline" size="icon" aria-label="Ajouter"><Plus /></Button>
          </form>
        )}
      </CardBody>
    </Card>
  );
}

function FairReturn({ fair, lotIds, onDone }: { fair: Fair; lotIds: string[]; onDone: () => void }) {
  const pieces = useById('pieces');
  const scan = useScanList(`salon-${fair.id}`);
  const expected = lotIds.map((pid) => ({ pieceId: pid, ref: pieces.get(pid)?.ref ?? pid, piece: pieces.get(pid) }));
  const seen = new Set(scan.scanned.map((s) => s.toUpperCase()));
  const returned = expected.filter((e) => seen.has(e.ref.toUpperCase()) || seen.has(e.pieceId.toUpperCase())).map((e) => e.pieceId);
  const missing = expected.filter((e) => !returned.includes(e.pieceId));
  const unexpected = scan.scanned.filter((s) => !expected.some((e) => e.ref.toUpperCase() === s.toUpperCase() || e.pieceId.toUpperCase() === s.toUpperCase()));
  return (
    <Card>
      <CardHeader title="Inventaire de retour" icon={<Undo2 />} description="Les ventes du salon sont déjà sorties du stock par la caisse : scannez les pièces qui rentrent." />
      <CardBody className="space-y-4">
        <ScanChecklist expected={expected} scanned={scan.scanned} onAdd={scan.add} onRemove={scan.remove} />
        {unexpected.length > 0 && <p className="text-[12.5px] text-warning">Scans hors du lot (ignorés) : {unexpected.join(', ')}</p>}
        <p className="text-[14px]"><strong>{returned.length}</strong> pièce(s) reviennent à l’atelier{missing.length > 0 && <>, <strong className="text-danger">{missing.length}</strong> manquante(s) — une vente oubliée ? Encaissez-la d’abord en caisse.</>}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onDone}>Plus tard</Button>
          <Button onClick={async () => {
            if (!(await confirmUnsettled(fair))) return;
            if (missing.length && !(await confirmDialog({
              title: `Noter ${missing.length} pièce${missing.length > 1 ? 's' : ''} manquante${missing.length > 1 ? 's' : ''} et clore le salon ?`,
              description: `${missing.slice(0, 5).map((m) => m.piece?.label ?? m.ref).join(', ')}${missing.length > 5 ? '…' : ''}. Elles sortent du stock. Une vente oubliée ? Encaissez-la d’abord en caisse, elle ne sera pas comptée manquante.`,
              confirmLabel: 'Valider le retour',
              cancelLabel: 'Revoir',
            }))) return;
            try {
              await validateFairReturn(db(), fair.id, { returned, missing: missing.map((m) => m.pieceId) });
              scan.clear();
              toast.success('Retour validé, salon clos');
              onDone();
            } catch (e) {
              fail(e);
            }
          }}>Valider le retour et clore le salon</Button>
        </div>
      </CardBody>
    </Card>
  );
}

function EditFairDialog({ fair, open, onOpenChange }: { fair: Fair; open: boolean; onOpenChange: (v: boolean) => void }) {
  const [name, setName] = useState(fair.name);
  const [place, setPlace] = useState(fair.place ?? '');
  const [start, setStart] = useState(fair.startDate);
  const [end, setEnd] = useState(fair.endDate);
  const [notes, setNotes] = useState(fair.notes ?? '');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Modifier le salon">
        <div className="space-y-3">
          <Field label="Nom"><Input value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Lieu"><Input value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Du"><DateInput value={start} onValueChange={(v) => v && setStart(v)} clearable={false} /></Field>
            <Field label="Au"><DateInput value={end} onValueChange={(v) => v && setEnd(v)} min={start} clearable={false} /></Field>
          </div>
          <Field label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></Field>
          <DialogFooter>
            <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button disabled={!name.trim()} onClick={async () => {
              await updateFair(db(), fair.id, { name: name.trim(), place: place.trim() || undefined, startDate: start, endDate: end < start ? start : end, notes }).catch(fail);
              onOpenChange(false);
            }}>Enregistrer</Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, BookmarkMinus, BookmarkPlus, MoreHorizontal, PackageCheck, Printer, Receipt, Scale, Store, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams, isPrecious } from '@orfesync/metals';
import { activeMovements, sortMovements } from '@orfesync/stock';
import type { Piece } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { PIECE_TODO_LABEL, daysSince, pieceQrPayload, pieceTodos, reservePiece, unreservePiece, updatePiece } from '@/lib/domain/pieces';
import { PieceStatusPill, useLocationNames, usePieceStates } from '@/features/pieces/piece-status';
import { NATURE_LABEL, ReserveDialog } from '@/features/pieces/reserve-dialog';
import { FoundDialog } from '@/features/pieces/found-dialog';
import { BackToList } from '@/components/ui/list-tools';
import { QrCode } from '@/components/qr';
import { PhotoPicker, BlobImage } from '@/components/photo-picker';
import { MetalBadge, MoneyInput, WeightInput } from '@/components/metal';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Switch } from '@/components/ui/input';
import { cn, fmtDate, fmtTime, money } from '@/lib/utils';
import { CertificateDialog } from '@/features/certificates/certificate-dialog';
import { deleteCatalog } from '@/features/catalog/delete-actions';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';

export default function Page() {
  return <Suspense><PieceSheet /></Suspense>;
}

function PieceSheet() {
  const id = useSearchParams().get('id');
  const rec = useRecord('pieces', id);
  const piece = rec && !rec.deletedAt ? rec : undefined;
  const pieces = useTable('pieces');
  if (!id || (!piece && pieces.length > 0)) {
    return <Card><EmptyState title="Pièce introuvable" action={<Button asChild variant="outline"><Link href="/pieces">Retour aux pièces</Link></Button>} /></Card>;
  }
  if (!piece) return null;
  return <PieceDetail piece={piece} />;
}

type Form = Pick<Piece, 'hallmarked'> & { realWeightMg?: number; pricePublicCents?: number; priceProCents?: number; recycled: boolean };
const toForm = (p: Piece): Form => ({ hallmarked: p.hallmarked, realWeightMg: p.realWeightMg, pricePublicCents: p.pricePublicCents, priceProCents: p.priceProCents, recycled: !!p.recycled });

function PieceDetail({ piece }: { piece: Piece }) {
  const w = useWorkshop();
  const models = useById('models');
  const variants = useById('variants');
  const batches = useById('productionBatches');
  const clients = useById('clients');
  const movements = useTable('movements');
  const states = usePieceStates();
  const locationNames = useLocationNames();
  const [form, setForm] = useState<Form>(() => toForm(piece));
  const [reserving, setReserving] = useState(false);
  const [finding, setFinding] = useState(false);
  const router = useRouter();
  useEffect(() => setForm(toForm(piece)), [piece.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = states.get(piece.id);
  const model = piece.modelId ? models.get(piece.modelId) : undefined;
  const variant = piece.variantId ? variants.get(piece.variantId) : undefined;
  const batch = piece.batchId ? batches.get(piece.batchId) : undefined;
  const history = useMemo(() => {
    const own = movements.filter((m) => m.pieceId === piece.id && !m.deletedAt);
    const active = new Set(activeMovements(own).map((m) => m.id));
    return sortMovements(own).reverse().map((m) => ({ m, cancelled: !active.has(m.id) }));
  }, [movements, piece.id]);
  const dirty = JSON.stringify(toForm(piece)) !== JSON.stringify(form);
  const precious = w.preciousMetals && isPrecious(piece.metal);
  const photo = piece.photoBlobIds[0] ?? model?.photoBlobIds[0];
  const canMove = !!s?.inStock;
  const todos = pieceTodos(piece, s, { weighable: precious });
  const since = s?.last?.at;
  const days = daysSince(since);
  const reservedClient = piece.reservedFor ? clients.get(piece.reservedFor) : undefined;
  // Document à l'origine de la situation actuelle (dépôt, salon, facture) : un clic pour y aller.
  const doc = s?.last?.docId && s.last.docType
    ? s.last.docType === 'consignment' ? { href: `/confies/depot?id=${s.last.docId}`, label: 'Voir le dépôt' }
    : s.last.docType === 'fair' ? { href: `/salons/fiche?id=${s.last.docId}`, label: 'Voir le salon' }
    : s.last.docType === 'invoice' ? { href: `/factures/fiche?id=${s.last.docId}`, label: 'Voir la facture' }
    : s.last.docType === 'production' ? { href: `/fabrication/lot?id=${s.last.docId}`, label: 'Voir le lot' }
    : undefined
    : undefined;
  const focusField = (id: string) => { const el = document.getElementById(id); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true }); };
  const unreserve = async () => {
    const before = { clientId: piece.reservedFor, note: piece.reservedNote };
    await unreservePiece(db(), piece.id);
    toast('Réservation levée', { duration: 8000, action: { label: 'Annuler', onClick: () => void reservePiece(db(), piece.id, before) } });
  };

  const save = async () => {
    await updatePiece(db(), piece.id, {
      hallmarked: form.hallmarked,
      realWeightMg: form.realWeightMg,
      pricePublicCents: form.pricePublicCents ?? 0,
      priceProCents: form.priceProCents ?? 0,
      recycled: form.recycled,
    });
    toast.success('Pièce enregistrée');
  };

  return (
    <div className="space-y-5">
      <BackToList path="/pieces" label="Pièces" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display font-mono text-[26px] sm:text-[30px]">{piece.ref}</h1>
          <p className="mt-0.5 text-[13.5px] text-muted-foreground">{piece.label}{piece.seriesQty ? ` · série : ${s?.qty ?? 0} sur ${piece.seriesQty} en stock` : ''}</p>
        </div>
        {s && (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <PieceStatusPill status={s.status} className="text-[13px]" />
            <p className="text-[12.5px] text-muted-foreground">
              {s.inStock && s.locationId ? locationNames.get(s.locationId) ?? s.locationId : null}
              {since ? `${s.inStock && s.locationId ? ' · ' : ''}depuis le ${fmtDate(since.slice(0, 10))}${days ? ` (${days} j)` : ''}` : null}
              {doc && <> · <Link className="underline hover:text-foreground" href={doc.href}>{doc.label}</Link></>}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {canMove && <Button asChild><Link href={`/factures/fiche?nouveau=1&piece=${piece.id}${reservedClient ? `&client=${reservedClient.id}` : ''}`}><Receipt /> Vendre</Link></Button>}
        {canMove && <Button asChild variant="outline"><Link href={`/confies/depot?nouveau=1&piece=${piece.id}`}><Store /> Mettre en dépôt</Link></Button>}
        {canMove && (piece.reservedAt
          ? <Button variant="outline" onClick={unreserve}><BookmarkMinus /> Lever la réservation</Button>
          : <Button variant="outline" onClick={() => setReserving(true)}><BookmarkPlus /> Réserver</Button>)}
        <Button asChild variant="outline"><Link href={`/pieces/etiquettes?ids=${piece.id}`}><Printer /> Étiquette</Link></Button>
        {w.preciousMetals && <CertificateDialog pieceId={piece.id} />}
        <Menu>
          <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Plus d’actions"><MoreHorizontal /></Button></MenuTrigger>
          <MenuContent>
            <MenuItem className="text-danger" onSelect={() => void deleteCatalog({ pieceIds: [piece.id] }, piece.ref).then((ok) => ok && router.push('/pieces'))}><Trash2 />Supprimer la pièce</MenuItem>
          </MenuContent>
        </Menu>
      </div>

      {(todos.length > 0 || piece.reservedAt) && (
        <div className="divide-y border border-warning/40 bg-warning-soft text-[13.5px]">
          {todos.map((t) => (
            <div key={t} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className={cn('mr-auto font-medium', t === 'missing' && 'text-danger')}>
                {t === 'label_price' ? `Prix changé depuis l’étiquette (imprimée à ${money(piece.labelPriceCents ?? 0)}, prix actuel ${money(piece.pricePublicCents)})` : t === 'missing' ? `Enregistrée manquante${since ? ` le ${fmtDate(since.slice(0, 10))}` : ''}` : PIECE_TODO_LABEL[t]}
              </span>
              {t === 'missing' && <Button size="sm" onClick={() => setFinding(true)}><PackageCheck /> Retrouvée</Button>}
              {(t === 'label_never' || t === 'label_price') && <Button asChild size="sm" variant="outline"><Link href={`/pieces/etiquettes?ids=${piece.id}`}><Printer /> Imprimer l’étiquette</Link></Button>}
              {t === 'no_price' && <Button size="sm" variant="outline" onClick={() => focusField('piece-price-public')}><Tag /> Fixer le prix</Button>}
              {t === 'no_weight' && <Button size="sm" variant="outline" onClick={() => focusField('piece-weight')}><Scale /> Saisir le poids</Button>}
            </div>
          ))}
          {piece.reservedAt && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2">
              <span className="mr-auto">
                Réservée le {fmtDate(piece.reservedAt.slice(0, 10))}
                {reservedClient ? <> pour <Link className="underline" href={`/clients/fiche?id=${reservedClient.id}`}>{[reservedClient.firstName, reservedClient.name].filter(Boolean).join(' ')}</Link></> : null}
                {piece.reservedNote ? ` — ${piece.reservedNote}` : ''}
              </span>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardBody className="space-y-4 pt-5">
            {/* Pleine largeur (iPad portrait) : photo et QR gardent une taille raisonnable */}
            <div className="flex max-w-lg gap-4 lg:max-w-none">
              <div className="aspect-square w-1/2 overflow-hidden border bg-muted">
                {photo ? <BlobImage id={photo} className="size-full object-cover" /> : <div className="grid size-full place-items-center text-[12px] text-muted-foreground">Pas de photo</div>}
              </div>
              <div className="flex w-1/2 flex-col items-center justify-center gap-1.5 border p-3">
                <QrCode value={pieceQrPayload(piece.ref)} size="100%" className="max-w-40" />
                <span className="font-mono text-[12px]">{piece.ref}</span>
              </div>
            </div>
            <Field label="Photos de la pièce" hint={!piece.photoBlobIds.length && model?.photoBlobIds.length ? 'Sans photo propre, celle du modèle est affichée.' : undefined}>
              <PhotoPicker ids={piece.photoBlobIds} onChange={(ids) => updatePiece(db(), piece.id, { photoBlobIds: ids })} max={10} ordered compactEmpty={!!model?.photoBlobIds.length} shareName={[model?.name, piece.ref].filter(Boolean).join(' ')} />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="La pièce" />
          <CardBody className="@container space-y-4">
            <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 text-[14px]">
              <dt className="text-muted-foreground">Modèle</dt>
              <dd>{model ? <Link href={`/modeles/fiche?id=${model.id}`} className="hover:underline">{model.name}</Link> : '—'}{variant ? ` — ${variant.label}` : ''}</dd>
              <dt className="text-muted-foreground">Lot</dt>
              <dd>{batch ? <Link href={`/fabrication/lot?id=${batch.id}`} className="font-mono text-[13px] hover:underline">{batch.number}</Link> : '—'}</dd>
              <dt className="text-muted-foreground">Métal</dt>
              <dd>{piece.metal ? <MetalBadge metal={piece.metal} fineness={piece.fineness} /> : '—'}</dd>
              <dt className="text-muted-foreground">Emplacement</dt>
              <dd>{s?.inStock && s.locationId ? locationNames.get(s.locationId) ?? s.locationId : 'Hors stock'}</dd>
              <dt className="text-muted-foreground">Étiquette</dt>
              <dd>{piece.labelPrintedAt ? `Imprimée le ${fmtDate(piece.labelPrintedAt.slice(0, 10))}` : 'Jamais imprimée'}</dd>
            </dl>
            <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <div className="grid gap-4 @[18rem]:grid-cols-2 @[30rem]:grid-cols-3">
                <Field label="Poids réel" hint={variant?.refWeightMg ? `Référence : ${formatGrams(variant.refWeightMg)}` : 'À peser'}>
                  <WeightInput id="piece-weight" valueMg={form.realWeightMg} onChangeMg={(realWeightMg) => setForm((f) => ({ ...f, realWeightMg }))} />
                </Field>
                <Field label="Prix public"><MoneyInput id="piece-price-public" valueCents={form.pricePublicCents} onChangeCents={(pricePublicCents) => setForm((f) => ({ ...f, pricePublicCents }))} /></Field>
                <Field label="Prix pro"><MoneyInput valueCents={form.priceProCents} onChangeCents={(priceProCents) => setForm((f) => ({ ...f, priceProCents }))} /></Field>
              </div>
              <p className="text-[13px] text-muted-foreground">Coût de revient : <span className="font-mono">{piece.costCents !== undefined ? money(piece.costCents) : '—'}</span></p>
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                {(precious || piece.hallmarked) && <Switch checked={form.hallmarked} onCheckedChange={(hallmarked) => setForm((f) => ({ ...f, hallmarked }))} label="Poinçonnée" />}
                {w.preciousMetals && <Switch checked={form.recycled} onCheckedChange={(recycled) => setForm((f) => ({ ...f, recycled }))} label="Métal recyclé" />}
              </div>
              {dirty && (
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" onClick={() => setForm(toForm(piece))}>Annuler</Button>
                  <Button type="submit">Enregistrer</Button>
                </div>
              )}
            </form>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Historique" description="Mouvements du journal pour cette pièce. Une correction apparaît comme un contre-mouvement, jamais comme une modification." />
        <CardBody className="divide-y p-0">
          {history.map(({ m, cancelled }) => (
            <div key={m.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-0.5 px-5 py-2.5 text-[13.5px]', cancelled && 'text-muted-foreground line-through decoration-muted-foreground/50')}>
              <span className="w-32 shrink-0 text-[12.5px] text-muted-foreground">{fmtDate(m.at.slice(0, 10))} {fmtTime(m.at)}</span>
              <span className="font-medium">{m.reverses ? `Annulation — ${NATURE_LABEL[m.nature]}` : NATURE_LABEL[m.nature]}</span>
              <span className="inline-flex items-center gap-1 text-muted-foreground">{locationNames.get(m.fromLocationId) ?? m.fromLocationId}<ArrowRight className="size-3" />{locationNames.get(m.toLocationId) ?? m.toLocationId}</span>
              {m.qty > 1 && <span className="font-mono text-[12.5px]">× {m.qty}</span>}
              {m.note && <span className="w-full pl-0 text-[12.5px] text-muted-foreground sm:w-auto">{m.note}</span>}
            </div>
          ))}
          {!history.length && <p className="px-5 py-4 text-[13px] text-muted-foreground">Aucun mouvement.</p>}
        </CardBody>
      </Card>

      <ReserveDialog piece={piece} open={reserving} onOpenChange={setReserving} />
      <FoundDialog piece={piece} open={finding} onOpenChange={setFinding} />
    </div>
  );
}

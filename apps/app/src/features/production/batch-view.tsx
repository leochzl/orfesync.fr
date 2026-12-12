'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CheckCircle2, Printer, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { formatGrams } from '@orfesync/metals';
import type { ProductionBatch } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useTable } from '@/lib/hooks';
import { batchPiecesMoved, cancelBatch } from '@/lib/domain/production';
import { PieceStatusPill, usePieceStates } from '@/features/pieces/piece-status';
import { StatusPill } from '@/components/metal';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { fmtDate, money } from '@/lib/utils';

/** Lot validé : récapitulatif, pièces créées, impression des étiquettes, annulation tant que rien n'a bougé. */
export function BatchView({ batch, justValidated }: { batch: ProductionBatch; justValidated?: boolean }) {
  const models = useById('models');
  const variants = useById('variants');
  const materials = useById('materials');
  const allPieces = useTable('pieces');
  const movements = useTable('movements');
  const states = usePieceStates();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');

  const pieceById = useMemo(() => new Map(allPieces.map((p) => [p.id, p])), [allPieces]);
  const pieces = batch.pieceIds.map((id) => pieceById.get(id)).filter((p) => !!p);
  const moved = useMemo(() => batchPiecesMoved(batch, movements.filter((m) => !m.deletedAt), pieceById), [batch, movements, pieceById]);
  const model = models.get(batch.modelId ?? variants.get(batch.lines[0]?.variantId ?? '')?.modelId ?? '');
  const units = batch.lines.reduce((s, l) => s + l.qty, 0);
  const labelsHref = `/pieces/etiquettes?lot=${batch.id}`;
  const labelCount = pieces.reduce((n, p) => n + (p.seriesQty ?? 1), 0);

  return (
    <div className="space-y-5">
      {justValidated && !batch.cancelledAt && pieces.length > 0 && (
        <Card className="border-success/40 bg-success-soft/40">
          <CardBody className="flex flex-wrap items-center gap-3 pt-4">
            <CheckCircle2 className="size-5 text-success" />
            <p className="flex-1 text-[14px]">Lot validé : {labelCount} pièce{labelCount > 1 ? 's' : ''} à l’atelier. Imprimer leurs étiquettes maintenant ?</p>
            <Button asChild><Link href={labelsHref}><Printer /> Imprimer les étiquettes de ces {labelCount} pièce{labelCount > 1 ? 's' : ''}</Link></Button>
          </CardBody>
        </Card>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title={model ? <Link href={`/modeles/fiche?id=${model.id}`} className="hover:underline">{model.name}</Link> : 'Lot'}
            description={`${fmtDate(batch.at.slice(0, 10))} · ${units} pièce${units > 1 ? 's' : ''}${batch.series ? ' (série)' : ''}`}
            action={batch.cancelledAt ? <StatusPill tone="danger">Annulé</StatusPill> : <StatusPill tone="success">Validé</StatusPill>}
          />
          <CardBody className="space-y-3 text-[14px]">
            <ul className="divide-y border">
              {batch.lines.map((l) => (
                <li key={l.variantId} className="flex justify-between px-3 py-1.5"><span>{variants.get(l.variantId)?.label ?? '—'}</span><span className="font-mono">× {l.qty}</span></li>
              ))}
            </ul>
            {batch.note && <p className="whitespace-pre-line text-[13px] text-muted-foreground">{batch.note}</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Matière et coût" />
          <CardBody className="space-y-3 text-[14px]">
            {batch.materialsUsed.length ? (
              <ul className="divide-y border">
                {batch.materialsUsed.map((m, i) => {
                  const mat = materials.get(m.materialId);
                  return (
                    <li key={i} className="flex justify-between gap-3 px-3 py-1.5">
                      <span className="truncate">{mat?.name ?? 'Matière'}</span>
                      <span className="font-mono">{mat?.unit === 'mg' ? formatGrams(m.qty) : m.qty}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground">Aucune matière sortie (pièces déjà faites).</p>
            )}
            <p>Temps : {batch.laborMinutes} min{batch.extraCostsCents ? ` · frais ${money(batch.extraCostsCents)}` : ''}</p>
            {batch.costPerUnitCents !== undefined && <p>Coût de revient : <span className="font-mono font-semibold">{money(batch.costPerUnitCents)}</span> par pièce</p>}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Pièces du lot"
          action={!batch.cancelledAt && pieces.length > 0 && <Button asChild size="sm" variant="outline"><Link href={labelsHref}><Printer /> Étiquettes</Link></Button>}
        />
        <CardBody className="divide-y p-0">
          {batch.cancelledAt && <p className="px-5 py-3 text-[13px] text-muted-foreground">Lot annulé le {fmtDate(batch.cancelledAt.slice(0, 10))} : les pièces ont été retirées et la matière est revenue à l’atelier.</p>}
          {pieces.map((p) => {
            const s = states.get(p.id);
            return (
              <Link key={p.id} href={`/pieces/fiche?id=${p.id}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-muted/60">
                <span className="font-mono text-[13px]">{p.ref}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">{p.label}{p.seriesQty ? ` · série de ${p.seriesQty}` : ''}</span>
                <span className="font-mono text-[13px]">{money(p.pricePublicCents)}</span>
                {s && <PieceStatusPill status={s.status} />}
              </Link>
            );
          })}
        </CardBody>
      </Card>

      {!batch.cancelledAt && (
        <div className="flex justify-end">
          <Button variant="ghost" disabled={moved.length > 0} title={moved.length ? 'Des pièces ont déjà quitté l’atelier' : undefined} onClick={() => setCancelOpen(true)}><Undo2 /> Annuler ce lot</Button>
        </div>
      )}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent title="Annuler ce lot ?" description="Chaque mouvement du lot reçoit un contre-mouvement : la matière revient à l’atelier et les pièces sont retirées. Le journal garde la trace des deux.">
          <Field label="Motif"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Erreur de pesée, mauvais modèle…" /></Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Garder le lot</Button>
            <Button variant="danger" onClick={async () => { await cancelBatch(db(), batch.id, reason); setCancelOpen(false); toast.success('Lot annulé'); }}>Annuler le lot</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Archive, ArchiveRestore, ArrowLeft, Gem, History, Pencil, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { fineWeightMg, formatGrams, isPrecious, valueAtMarketCents } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { updateMaterial } from '@/lib/domain/materials';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MetalBadge, StatusPill } from '@/components/metal';
import { MaterialDialog } from '@/features/materials/material-dialog';
import { AdjustDialog } from '@/features/materials/adjust-dialog';
import { MovementJournal } from '@/features/materials/movement-journal';
import { FORM_LABEL, KIND_LABEL, formatQty, locationLabel } from '@/features/materials/labels';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><MaterialSheet /></Suspense>;
}

function MaterialSheet() {
  const id = useSearchParams().get('id');
  const material = useRecord('materials', id);
  const allMovements = useTable('movements');
  const locations = useById('locations');
  const { byMetal } = useMetalPrices();
  const [editing, setEditing] = useState(false);
  const [adjusting, setAdjusting] = useState(false);

  const movements = useMemo(() => allMovements.filter((m) => m.materialId === id), [allMovements, id]);
  const perLocation = useMemo(() => {
    const ids = new Set<string>([WORKSHOP]);
    for (const m of movements) { ids.add(m.fromLocationId); ids.add(m.toLocationId); }
    ids.delete(OUTSIDE);
    return [...ids].map((loc) => ({
      loc,
      own: materialStock(movements, id ?? '', { locationId: loc }),
      client: (() => { const all = materialStock(movements, id ?? '', { locationId: loc, includeClientOwned: true }); const own = materialStock(movements, id ?? '', { locationId: loc }); return { qty: all.qty - own.qty, weightMg: all.weightMg - own.weightMg }; })(),
    })).filter((r) => r.loc === WORKSHOP || r.own.qty !== 0 || r.client.qty !== 0);
  }, [movements, id]);

  if (!material) {
    return <EmptyState icon={<Gem />} title="Matière introuvable" action={<Button asChild variant="outline"><Link href="/matieres">Retour aux matières</Link></Button>} />;
  }

  const total = materialStock(movements, material.id);
  const totalClient = materialStock(movements, material.id, { includeClientOwned: true }).weightMg - total.weightMg;
  const workshopQty = perLocation.find((r) => r.loc === WORKSHOP)?.own.qty ?? 0;
  const isMetal = material.kind === 'metal';
  const price = isPrecious(material.metal) ? byMetal[material.metal] : undefined;
  const valueCents = isMetal && material.metal && material.fineness && price ? valueAtMarketCents({ metal: material.metal, fineness: material.fineness, weightMg: Math.max(0, total.weightMg) }, { [material.metal]: price.pricePerGramCents }) : 0;
  const alert = material.alertThreshold != null && workshopQty <= material.alertThreshold;

  return (
    <div className="space-y-5">
      <Link href="/matieres" className="no-print inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Matières</Link>
      <PageHeader
        title={material.name}
        description={<span className="inline-flex flex-wrap items-center gap-2">{KIND_LABEL[material.kind]}{material.form ? ` · ${FORM_LABEL[material.form]}` : ''}{material.dimensions ? ` · ${material.dimensions}` : ''} <MetalBadge metal={material.metal} fineness={material.fineness} />{material.archived && <StatusPill>Archivée</StatusPill>}</span>}
        actions={<>
          <Button variant="outline" onClick={() => setAdjusting(true)}><Scale /> Inventaire</Button>
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Modifier</Button>
          <Button variant="ghost" onClick={async () => { await updateMaterial(material.id, { archived: !material.archived }); toast.success(material.archived ? 'Matière réactivée.' : 'Matière archivée : elle reste au journal.'); }}>
            {material.archived ? <><ArchiveRestore /> Réactiver</> : <><Archive /> Archiver</>}
          </Button>
        </>}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={cn('p-4', alert && 'border-danger/40')}>
          <p className="text-[12.5px] text-muted-foreground">Stock à l’atelier</p>
          <p className={cn('mt-1 font-mono text-xl font-semibold tabular-nums', (alert || workshopQty < 0) && 'text-danger')}>{formatQty(material.unit, workshopQty)}</p>
          <p className="text-[12.5px] text-muted-foreground">{material.alertThreshold != null ? `Seuil d’alerte : ${formatQty(material.unit, material.alertThreshold)}` : 'Pas de seuil d’alerte'}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[12.5px] text-muted-foreground">Tous emplacements</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatQty(material.unit, total.qty)}</p>
          {!isMetal && total.weightMg > 0 && <p className="font-mono text-[12.5px] text-muted-foreground">{formatGrams(total.weightMg)}</p>}
        </Card>
        {isMetal && material.fineness ? (
          <Card className="p-4">
            <p className="text-[12.5px] text-muted-foreground">Poids fin</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{formatGrams(fineWeightMg(total.weightMg, material.fineness))}</p>
            <p className="text-[12.5px] text-muted-foreground">{material.fineness} ‰ × poids</p>
          </Card>
        ) : null}
        {isMetal && isPrecious(material.metal) && (
          <Card className="p-4">
            <p className="text-[12.5px] text-muted-foreground">Valeur au cours</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{price ? money(valueCents) : '—'}</p>
            <p className="text-[12.5px] text-muted-foreground">{price ? `${money(price.pricePerGramCents)} /g fin · ${fmtDate(price.date, 'd MMM')} · ${price.source}` : 'Cours inconnu : Réglages › Mes prix'}</p>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader title="Stock par emplacement" icon={<Scale />} />
        <CardBody className="p-0">
          <table className="w-full text-[13.5px]">
            <tbody className="divide-y border-t">
              {perLocation.map(({ loc, own, client }) => (
                <tr key={loc}>
                  <td className="px-5 py-2.5">{locationLabel(locations, loc)}</td>
                  <td className={cn('px-5 py-2.5 text-right font-mono tabular-nums', own.qty < 0 && 'text-danger')}>{formatQty(material.unit, own.qty)}</td>
                  <td className="px-5 py-2.5 text-right text-[12.5px] text-muted-foreground">{client.qty ? <>dont matière cliente en plus : <span className="font-mono">{formatQty(material.unit, client.qty)}</span></> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalClient > 0 && <p className="border-t px-5 py-2.5 text-[12.5px] text-muted-foreground">Matière des clientes ({formatGrams(totalClient)}) : propriété des clientes, non comptée dans le stock ni dans la valeur.</p>}
          {perLocation.some((r) => r.own.qty < 0) && <p className="border-t px-5 py-2.5 text-[12.5px] text-danger">Stock négatif : un achat ou un stock de départ manque probablement. Faites un inventaire pour le constater.</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Journal des mouvements" icon={<History />} description="Immuable : une erreur se corrige par un contre-mouvement, l’original reste visible." />
        <MovementJournal material={material} movements={movements} />
      </Card>

      <MaterialDialog open={editing} onOpenChange={setEditing} material={material} />
      <AdjustDialog open={adjusting} onOpenChange={setAdjusting} material={material} />
    </div>
  );
}

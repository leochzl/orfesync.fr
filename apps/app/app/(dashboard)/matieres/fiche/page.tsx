'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Archive, ArchiveRestore, Gem, History, MoreHorizontal, Pencil, Scale, ShoppingBag, Trash2 } from 'lucide-react';
import { db } from '@/lib/data';
import { removeWithUndo } from '@/lib/undo';
import { materialDeleteBlock } from '@/lib/domain/deletion';
import { toast } from 'sonner';
import { fineWeightMg, formatGrams, isPrecious, valueAtMarketCents } from '@orfesync/metals';
import { OUTSIDE, WORKSHOP, materialStock } from '@orfesync/stock';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { useMetalPrices } from '@/lib/prices';
import { updateMaterial } from '@/lib/domain/materials';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { MetalBadge, StatusPill } from '@/components/metal';
import { MaterialDialog } from '@/features/materials/material-dialog';
import { AdjustDialog } from '@/features/materials/adjust-dialog';
import { MovementJournal } from '@/features/materials/movement-journal';
import { FORM_LABEL, KIND_LABEL, formatQty, locationLabel } from '@/features/materials/labels';
import { BackToList } from '@/components/ui/list-tools';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><MaterialSheet /></Suspense>;
}

function MaterialSheet() {
  const id = useSearchParams().get('id');
  const rec = useRecord('materials', id);
  const material = rec && !rec.deletedAt ? rec : undefined;
  const router = useRouter();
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
  const alert = !material.archived && material.alertThreshold != null && workshopQty <= material.alertThreshold;
  const negative = perLocation.some((r) => r.own.qty < 0);
  const lastAt = movements.reduce<string | undefined>((d, m) => (!d || m.at > d ? m.at : d), undefined);
  const buyHref = `/achats/nouveau?type=fournisseur&matiere=${material.id}`;
  // Jamais utilisée (aucun mouvement, aucune nomenclature) : suppression avec « Annuler » ; sinon on explique et on archive
  const remove = async () => {
    const block = materialDeleteBlock(db(), material.id);
    if (block) return void toast.error(`Impossible de supprimer « ${material.name} » : ${block}.`, { duration: 10_000 });
    await removeWithUndo('materials', material.id, `Matière « ${material.name} » supprimée`);
    router.push('/matieres');
  };
  const toggleArchive = async () => { await updateMaterial(material.id, { archived: !material.archived }); toast.success(material.archived ? 'Matière réactivée.' : 'Matière archivée : elle reste au journal.'); };

  return (
    <div className="space-y-5">
      <BackToList href="/matieres" label="Matières" />
      <PageHeader
        title={material.name}
        description={<span className="inline-flex flex-wrap items-center gap-2">{KIND_LABEL[material.kind]}{material.form ? ` · ${FORM_LABEL[material.form]}` : ''}{material.dimensions ? ` · ${material.dimensions}` : ''} <MetalBadge metal={material.metal} fineness={material.fineness} />{material.archived && <StatusPill>Archivée</StatusPill>}</span>}
        actions={<>
          {!material.archived && <Button variant="outline" asChild><Link href={buyHref}><ShoppingBag /> Acheter</Link></Button>}
          <Button variant="outline" onClick={() => setAdjusting(true)}><Scale /> Inventaire</Button>
          <Button variant="outline" onClick={() => setEditing(true)}><Pencil /> Modifier</Button>
          <Menu>
            <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Autres actions"><MoreHorizontal /></Button></MenuTrigger>
            <MenuContent>
              <MenuItem onSelect={toggleArchive}>{material.archived ? <><ArchiveRestore /> Réactiver</> : <><Archive /> Archiver</>}</MenuItem>
              <MenuItem className="text-danger" onSelect={() => void remove()}><Trash2 /> Supprimer</MenuItem>
            </MenuContent>
          </Menu>
        </>}
      />

      {/* À faire pour cette matière (docs/13 §5) */}
      {(negative || alert || material.archived) && (
        <div className="space-y-2">
          {negative && (
            <div className="flex flex-wrap items-center gap-3 border border-danger/30 bg-danger-soft px-4 py-3 text-[13.5px] text-danger">
              <AlertTriangle className="size-4 shrink-0" />
              <span className="min-w-[min(100%,14rem)] flex-1">Stock négatif : un achat ou un stock de départ manque probablement. Pesez ou comptez, l’inventaire écrit l’écart.</span>
              <Button size="sm" variant="outline" onClick={() => setAdjusting(true)}><Scale /> Faire l’inventaire</Button>
            </div>
          )}
          {alert && !negative && (
            <div className="flex flex-wrap items-center gap-3 border border-danger/30 bg-danger-soft px-4 py-3 text-[13.5px] text-danger">
              <AlertTriangle className="size-4 shrink-0" />
              <span className="min-w-[min(100%,14rem)] flex-1">À racheter : {formatQty(material.unit, workshopQty)} à l’atelier, seuil d’alerte {formatQty(material.unit, material.alertThreshold!)}.</span>
              <Button size="sm" variant="outline" asChild><Link href={buyHref}><ShoppingBag /> Enregistrer un achat</Link></Button>
            </div>
          )}
          {material.archived && (
            <div className="flex flex-wrap items-center gap-3 border bg-muted/40 px-4 py-3 text-[13.5px]">
              <Archive className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-[min(100%,14rem)] flex-1">Matière archivée : elle n’apparaît plus dans les listes ni dans les choix, son journal reste consultable.</span>
              <Button size="sm" variant="outline" onClick={toggleArchive}><ArchiveRestore /> Réactiver</Button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className={cn('p-4', alert && 'border-danger/40')}>
          <p className="text-[12.5px] text-muted-foreground">Stock à l’atelier</p>
          <p className={cn('mt-1 font-mono text-xl font-semibold tabular-nums', (alert || workshopQty < 0) && 'text-danger')}>{formatQty(material.unit, workshopQty)}</p>
          <p className="text-[12.5px] text-muted-foreground">{material.alertThreshold != null ? `Seuil d’alerte : ${formatQty(material.unit, material.alertThreshold)}` : <button type="button" className="underline-offset-4 hover:text-foreground hover:underline" onClick={() => setEditing(true)}>Pas de seuil d’alerte : en fixer un</button>}</p>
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
                  <td className="px-4 py-2.5 sm:px-5">
                    {locationLabel(locations, loc)}
                    {/* Téléphone : la matière cliente passe sous l'emplacement */}
                    {client.qty ? <p className="text-[12.5px] text-muted-foreground md:hidden">dont matière cliente en plus : <span className="font-mono">{formatQty(material.unit, client.qty)}</span></p> : null}
                  </td>
                  <td className={cn('whitespace-nowrap px-4 py-2.5 text-right align-top font-mono tabular-nums sm:px-5 md:align-middle', own.qty < 0 && 'text-danger')}>{formatQty(material.unit, own.qty)}</td>
                  <td className="hidden px-5 py-2.5 text-right text-[12.5px] text-muted-foreground md:table-cell">{client.qty ? <>dont matière cliente en plus : <span className="font-mono">{formatQty(material.unit, client.qty)}</span></> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {totalClient > 0 && <p className="border-t px-4 py-2.5 sm:px-5 text-[12.5px] text-muted-foreground">Matière des clientes ({formatGrams(totalClient)}) : propriété des clientes, non comptée dans le stock ni dans la valeur.</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Journal des mouvements" icon={<History />} description={`Immuable : une erreur se corrige par un contre-mouvement, l’original reste visible.${lastAt ? ` Dernier mouvement le ${fmtDate(lastAt, 'd MMMM yyyy')}.` : ''}`} />
        <MovementJournal material={material} movements={movements} />
      </Card>

      <MaterialDialog open={editing} onOpenChange={setEditing} material={material} />
      <AdjustDialog open={adjusting} onOpenChange={setAdjusting} material={material} />
    </div>
  );
}

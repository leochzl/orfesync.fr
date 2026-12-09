'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { Hammer, Plus } from 'lucide-react';
import { formatGrams } from '@orfesync/metals';
import { useById, useTable } from '@/lib/hooks';
import { StatusPill } from '@/components/metal';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { fmtDate, money } from '@/lib/utils';

/** Lots de fabrication : brouillons en tête, puis validés du plus récent au plus ancien. */
export default function ProductionPage() {
  const batches = useTable('productionBatches');
  const models = useById('models');
  const variants = useById('variants');
  const materials = useById('materials');
  const rows = useMemo(
    () => batches.filter((b) => !b.deletedAt).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.at.localeCompare(a.at)),
    [batches],
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Fabrication"
        description="Un lot = un modèle, ses déclinaisons, la matière pesée et le temps passé. Valider crée les pièces."
        actions={<Button asChild><Link href="/fabrication/lot"><Plus /> Nouveau lot</Link></Button>}
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Hammer />} title="Aucun lot pour l’instant" description="Refaire un modèle qui marche = relancer un lot : « 6 triples liens, T52 à T58, 38 g d’argent 925 »." action={<Button asChild><Link href="/fabrication/lot"><Plus /> Premier lot</Link></Button>} />
        ) : (
          <div className="divide-y">
            {rows.map((b) => {
              const model = models.get(b.modelId ?? variants.get(b.lines[0]?.variantId ?? '')?.modelId ?? '');
              const units = b.lines.reduce((s, l) => s + l.qty, 0);
              const metalMg = b.materialsUsed.filter((m) => materials.get(m.materialId)?.unit === 'mg').reduce((s, m) => s + m.qty, 0);
              return (
                <Link key={b.id} href={`/fabrication/lot?id=${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-muted/60">
                  <span className="w-36 font-mono text-xs text-muted-foreground">{b.number}</span>
                  <span className="min-w-40 flex-1 font-medium">{model?.name ?? 'Modèle ?'}</span>
                  <span className="text-[13px] text-muted-foreground">{fmtDate(b.at.slice(0, 10))} · {units} pce{metalMg ? ` · ${formatGrams(metalMg)}` : ''}</span>
                  {b.cancelledAt ? <StatusPill tone="danger">Annulé</StatusPill> : b.status === 'draft' ? <StatusPill tone="warning">Brouillon</StatusPill> : <span className="w-24 text-right font-mono text-[13px]">{b.costPerUnitCents !== undefined ? `${money(b.costPerUnitCents)}/pce` : ''}</span>}
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

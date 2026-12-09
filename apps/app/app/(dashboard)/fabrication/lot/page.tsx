'use client';
import Link from 'next/link';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { draftFromBatch, emptyDraft } from '@/lib/domain/production';
import { BatchEditor } from '@/features/production/batch-editor';
import { BatchView } from '@/features/production/batch-view';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function Page() {
  return <Suspense><Lot /></Suspense>;
}

/** `/fabrication/lot` : nouveau lot (`?modele=` pour partir d'un modèle) ; `?id=` : brouillon à reprendre ou lot validé. */
function Lot() {
  const params = useSearchParams();
  const id = params.get('id');
  const modelId = params.get('modele') ?? '';
  const batch = useRecord('productionBatches', id);
  const batches = useTable('productionBatches');
  const variants = useById('variants');
  const initial = useMemo(() => (batch ? draftFromBatch(batch, variants) : emptyDraft(modelId)), [batch?.id, modelId]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = <Link href="/fabrication" className="inline-flex items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" /> Fabrication</Link>;
  if (id && !batch) {
    if (!batches.length) return null;
    return <Card><EmptyState title="Lot introuvable" action={<Button asChild variant="outline"><Link href="/fabrication">Retour</Link></Button>} /></Card>;
  }
  if (batch?.status === 'done') {
    return (
      <div className="space-y-4">
        {back}
        <PageHeader title={`Lot ${batch.number}`} />
        <BatchView batch={batch} justValidated={params.get('valide') === '1'} />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {back}
      <PageHeader title={batch ? `Lot ${batch.number}` : 'Nouveau lot'} description="Modèle → déclinaisons × quantités → matière pesée → temps → coût de revient et prix." />
      <BatchEditor key={batch?.id ?? `new-${modelId}`} initial={initial} batchId={batch?.id} number={batch?.number} />
    </div>
  );
}

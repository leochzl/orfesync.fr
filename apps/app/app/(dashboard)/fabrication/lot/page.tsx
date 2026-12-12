'use client';
import Link from 'next/link';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useById, useRecord, useTable } from '@/lib/hooks';
import { draftFromBatch, emptyDraft } from '@/lib/domain/production';
import { BatchEditor } from '@/features/production/batch-editor';
import { BatchView } from '@/features/production/batch-view';
import { BackToList } from '@/components/ui/list-tools';
import { DraftSteps } from '@/features/production/draft-steps';
import { batchDraftProgress } from '@/lib/domain/atelier-views';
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

  const back = <BackToList href="/fabrication" label="Fabrication" />;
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
      <PageHeader title={batch ? `Lot ${batch.number}` : 'Nouveau lot'} description={batch ? <span className="inline-flex flex-wrap items-center gap-2">Brouillon enregistré <DraftSteps progress={batchDraftProgress({ ...batch, modelId: initial.modelId })} /></span> : 'Modèle → déclinaisons × quantités → matière pesée → temps → coût de revient et prix.'} />
      <BatchEditor key={batch?.id ?? `new-${modelId}`} initial={initial} batchId={batch?.id} number={batch?.number} />
    </div>
  );
}

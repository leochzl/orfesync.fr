'use client';
import Link from 'next/link';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Flame } from 'lucide-react';
import { useRecord } from '@/lib/hooks';
import { EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/metal';
import { MeltEditor } from '@/features/melts/melt-editor';
import { BackToList } from '@/components/ui/list-tools';
import { DraftSteps } from '@/features/production/draft-steps';
import { meltDraftProgress } from '@/lib/domain/atelier-views';
import { fmtDate } from '@/lib/utils';

export default function Page() {
  return <Suspense><MeltSheet /></Suspense>;
}

function MeltSheet() {
  const id = useSearchParams().get('id');
  const batch = useRecord('meltBatches', id);
  if (!batch) return <EmptyState icon={<Flame />} title="Lot introuvable" action={<Button asChild variant="outline"><Link href="/fontes">Retour aux fontes</Link></Button>} />;
  return (
    <div className="max-w-4xl space-y-5">
      <BackToList href="/fontes" label="Fontes" />
      <PageHeader
        title={<span className="font-mono">{batch.number}</span>}
        description={<span className="inline-flex flex-wrap items-center gap-2">Lot de fonte du {fmtDate(batch.at, 'd MMMM yyyy')} {batch.status === 'done' ? <StatusPill tone="success">Validé</StatusPill> : <><StatusPill tone="warning">Brouillon</StatusPill><DraftSteps progress={meltDraftProgress(batch)} /></>}</span>}
      />
      <MeltEditor key={batch.id} batch={batch} />
    </div>
  );
}

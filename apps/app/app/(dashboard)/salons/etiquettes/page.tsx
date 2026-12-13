'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PartnerLabels } from '@/features/fairs/partner-labels';

function Labels() {
  const q = useSearchParams();
  return <PartnerLabels fairId={q.get('id') ?? ''} partnerId={q.get('partenaire') ?? undefined} />;
}

export default function Page() {
  return <Suspense><Labels /></Suspense>;
}

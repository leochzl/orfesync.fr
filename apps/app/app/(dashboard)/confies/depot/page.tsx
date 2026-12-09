'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { DepotPrepare } from '@/features/consignment/depot-prepare';
import { DepotView } from '@/features/consignment/depot-view';

function Depot() {
  const q = useSearchParams();
  const id = q.get('id');
  const preset = [...(q.get('pieces')?.split(',') ?? []), ...(q.get('piece') ? [q.get('piece')!] : [])].map((s) => s.trim()).filter(Boolean);
  if (!id || q.get('nouveau') === '1') return <DepotPrepare preset={preset} />;
  return <DepotView id={id} />;
}

export default function Page() {
  return <Suspense><Depot /></Suspense>;
}

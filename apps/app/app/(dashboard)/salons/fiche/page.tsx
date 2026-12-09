'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { FairView } from '@/features/fairs/fair-view';

function Fiche() {
  return <FairView id={useSearchParams().get('id') ?? ''} />;
}

export default function Page() {
  return <Suspense><Fiche /></Suspense>;
}

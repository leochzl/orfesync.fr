'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ReturnView } from '@/features/consignment/return-view';

function Retour() {
  return <ReturnView id={useSearchParams().get('id') ?? ''} />;
}

export default function Page() {
  return <Suspense><Retour /></Suspense>;
}

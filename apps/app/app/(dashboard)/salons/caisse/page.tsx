'use client';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Register } from '@/features/pos/register';

function Caisse() {
  const q = useSearchParams();
  const preset = (q.get('pieces') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return <Register fairId={q.get('id') ?? undefined} preset={preset} />;
}

export default function Page() {
  return <Suspense><Caisse /></Suspense>;
}

'use client';
import { Suspense } from 'react';
import { FairList } from '@/features/fairs/fair-list';

export default function Page() {
  return <Suspense><FairList /></Suspense>;
}

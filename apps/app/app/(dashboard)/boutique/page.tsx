'use client';
import { Suspense } from 'react';
import { EshopPage } from '@/features/eshop/eshop-page';

export default function Page() {
  return <Suspense><EshopPage /></Suspense>;
}

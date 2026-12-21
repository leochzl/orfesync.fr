'use client';
import { Suspense } from 'react';
import { SitePage } from '@/features/site/site-page';

export default function Page() {
  return <Suspense><SitePage section="commandes" /></Suspense>;
}

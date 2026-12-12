'use client';
import { Suspense } from 'react';
import { ConsignmentList } from '@/features/consignment/consignment-list';

export default function Page() {
  return <Suspense><ConsignmentList /></Suspense>;
}

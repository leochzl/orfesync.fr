'use client';
import { PageHeader } from '@/components/ui/card';
import { ShowcaseCard } from '@/features/showcase/showcase-card';

export default function Page() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Ma vitrine" />
      <ShowcaseCard />
    </div>
  );
}

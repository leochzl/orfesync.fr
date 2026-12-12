'use client';
import { PageHeader } from '@/components/ui/card';
import { ShowcaseCard } from '@/features/showcase/showcase-card';

export default function Page() {
  return (
    <div className="max-w-3xl">
      <PageHeader title="Ma vitrine" description="Votre page publique OrfèSync : vos modèles choisis, où vous trouver, demande de sur-mesure." />
      <ShowcaseCard />
    </div>
  );
}

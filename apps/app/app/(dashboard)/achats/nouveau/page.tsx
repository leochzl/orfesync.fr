'use client';
import Link from 'next/link';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeader } from '@/components/ui/card';
import { PURCHASE_TYPE_PARAM } from '@/lib/domain/purchases';
import { PurchaseForm } from '@/features/purchases/purchase-form';
import { BackToList } from '@/components/ui/list-tools';
import { cn } from '@/lib/utils';

export default function Page() {
  return <Suspense><NewPurchase /></Suspense>;
}

const TYPES = [
  ['particulier', 'Particulier'],
  ['fournisseur', 'Fournisseur'],
  ['cliente', 'Matière cliente'],
] as const;

const TITLES = {
  individual: ['Achat à un particulier', 'Vieux bijoux, débris : identité, pesée, paiement et signature. Le livre de police se remplit tout seul.'],
  supplier: ['Achat fournisseur', 'Fil, plaque, grenaille, fournitures : la matière entre en stock.'],
  client_material: ['Matière cliente', 'Bijoux confiés par une cliente pour une transformation : pesés, reçus, jamais comptés dans votre stock.'],
} as const;

function NewPurchase() {
  const type = useSearchParams().get('type') ?? 'particulier';
  const kind = PURCHASE_TYPE_PARAM[type] ?? 'individual';
  const [title, description] = TITLES[kind];
  return (
    <div>
      <BackToList href="/achats" label="Achats & récupérations" className="" />
      <div className="mt-3 mb-4 flex gap-1 overflow-x-auto border-b">
        {TYPES.map(([v, l]) => (
          <Link key={v} href={`/achats/nouveau?type=${v}`} replace aria-current={PURCHASE_TYPE_PARAM[v] === kind ? 'page' : undefined} className={cn('-mb-px shrink-0 border-b-2 border-transparent px-3 py-2.5 text-[13.5px] pointer-coarse:py-3 font-medium text-muted-foreground hover:text-foreground', PURCHASE_TYPE_PARAM[v] === kind && 'border-lav-600 text-foreground')}>{l}</Link>
        ))}
      </div>
      <PageHeader title={title} description={description} />
      <PurchaseForm key={kind} kind={kind} />
    </div>
  );
}

'use client';
import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useRecord } from '@/lib/hooks';
import { clientName } from '@/lib/domain/clients';
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE, ORDER_TYPE_LABEL } from '@/lib/domain/orders';
import { NewOrderForm } from '@/features/orders/new-order';
import { OrderSheet } from '@/features/orders/order-sheet';
import { BackToList } from '@/components/ui/list-tools';
import { EmptyState, PageHeader } from '@/components/ui/card';
import { StatusPill } from '@/components/metal';

export default function Page() {
  return <Suspense><Fiche /></Suspense>;
}

function Fiche() {
  const params = useSearchParams();
  const order = useRecord('orders', params.get('id'));
  const client = useRecord('clients', order?.clientId);
  const back = <BackToList path="/commandes" label="Commandes" className="mb-2" />;
  if (params.get('nouveau') === '1') {
    return (
      <div className="min-w-0">
        {back}
        <PageHeader title="Nouvelle commande" />
        <NewOrderForm clientId={params.get('client') ?? undefined} />
      </div>
    );
  }
  if (!order) {
    return (
      <div>
        {back}
        <EmptyState title="Commande introuvable" description="Elle a peut-être été supprimée, ou n’est pas encore synchronisée sur cet appareil." />
      </div>
    );
  }
  return (
    <div className="min-w-0">
      {back}
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{order.title}<StatusPill tone={ORDER_STATUS_TONE[order.status]}>{ORDER_STATUS_LABEL[order.status]}</StatusPill></span>}
        description={<><span className="font-mono">{order.number}</span> · {ORDER_TYPE_LABEL[order.type]} · {client ? <Link href={`/clients/fiche?id=${client.id}`} className="underline">{clientName(client)}</Link> : 'client supprimé'}</>}
      />
      <OrderSheet order={order} />
    </div>
  );
}

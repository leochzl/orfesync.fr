'use client';
import { Suspense, useMemo } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { db } from '@/lib/data';
import { useRecord, useWorkshop } from '@/lib/hooks';
import { KIND_LABEL, type InvoiceDraft, type InvoiceKind } from '@/lib/domain/invoices';
import { InvoiceEditor } from '@/features/invoices/invoice-editor';
import { InvoiceView } from '@/features/invoices/invoice-view';
import { EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export default function Page() {
  return <Suspense><Fiche /></Suspense>;
}

const KINDS: InvoiceKind[] = ['invoice', 'quote', 'deposit'];

function Fiche() {
  const params = useSearchParams();
  const id = params.get('id');
  const isNew = params.get('nouveau') === '1';
  const rec = useRecord('invoices', id);
  const w = useWorkshop();

  // Valeurs de départ d'un nouveau document : ?type=quote|invoice|deposit&client=&piece=&commande=
  const initial = useMemo<InvoiceDraft>(() => {
    if (rec) {
      return {
        kind: rec.kind,
        clientId: rec.clientId,
        dueAt: rec.dueAt,
        lines: rec.lines.map((l) => ({ ...l })),
        depositIds: rec.depositIds,
        orderId: rec.orderId,
        consignmentId: rec.consignmentId,
        creditFor: rec.creditFor,
        quoteId: rec.quoteId,
        note: rec.note,
      };
    }
    const t = params.get('type') as InvoiceKind | null;
    const kind: InvoiceKind = t && KINDS.includes(t) ? t : 'invoice';
    const store = db();
    const orderId = params.get('commande') ?? undefined;
    const order = orderId ? store.get('orders', orderId) : undefined;
    const clientId = params.get('client') ?? order?.clientId ?? undefined;
    const client = clientId ? store.get('clients', clientId) : undefined;
    const piece = params.get('piece') ? store.get('pieces', params.get('piece')!) : undefined;
    const lines: InvoiceDraft['lines'] = piece
      ? [{ label: piece.label, nature: 'sale', qty: 1, unitPriceCents: client?.kind === 'b2b' ? piece.priceProCents : piece.pricePublicCents, pieceId: piece.id, ...(piece.realWeightMg ? { weightMg: piece.realWeightMg } : {}), ...(piece.fineness ? { fineness: piece.fineness } : {}) }]
      : [{ label: order ? order.title : '', nature: order ? (order.type === 'repair' || order.type === 'transformation' ? 'service' : 'sale') : '', qty: 1, unitPriceCents: 0 }];
    return { kind, ...(clientId ? { clientId } : {}), ...(order ? { orderId: order.id } : {}), lines };
  }, [rec?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = (
    <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2"><Link href="/factures"><ChevronLeft />Factures</Link></Button>
  );

  if (!isNew && !rec) {
    return (
      <div>
        {back}
        <EmptyState title="Document introuvable" description="Il a peut-être été supprimé, ou n’est pas encore synchronisé sur cet appareil." />
      </div>
    );
  }
  const editing = isNew || rec?.status === 'draft';
  return (
    <div className="min-w-0">
      {back}
      <PageHeader title={rec?.number ? `${KIND_LABEL[rec.kind]} ${rec.number}` : `${KIND_LABEL[initial.kind]} — nouveau`}
        description={w.vatRegime === 'franchise' ? 'Franchise en base de TVA : montants sans TVA.' : undefined} />
      {editing ? <InvoiceEditor key={rec?.id ?? 'new'} id={rec?.id} initial={initial} autoOpen={params.get('ouvrir')} /> : <InvoiceView rec={rec!} />}
    </div>
  );
}

'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Ban, Camera, FileDown, Loader2, MoreHorizontal, Printer, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { useById, useRecord, useTable, useWorkshop } from '@/lib/hooks';
import { addPurchasePhotos, cancelPurchase, PURCHASE_KIND_LABEL } from '@/lib/domain/purchases';
import { purchaseMissing } from '@/lib/domain/atelier-views';
import { EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { StatusPill } from '@/components/metal';
import { BlobImage, PhotoPicker } from '@/components/photo-picker';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { BackToList } from '@/components/ui/list-tools';
import { PurchaseReceipt } from '@/features/purchases/receipt';
import { ReasonDialog } from '@/features/materials/reason-dialog';
import { downloadBlob } from '@/lib/download';
import { fmtDate } from '@/lib/utils';

export default function Page() {
  return <Suspense><PurchaseSheet /></Suspense>;
}

function PurchaseSheet() {
  const id = useSearchParams().get('id');
  const purchase = useRecord('purchases', id);
  const counterparties = useById('counterparties');
  const materials = useById('materials');
  const registry = useTable('registry');
  const w = useWorkshop();
  const [cancelling, setCancelling] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const entries = useMemo(() => {
    const ids = new Set(purchase?.movementIds ?? []);
    return registry.filter((e) => ids.has(e.movementId) && !e.reverses);
  }, [registry, purchase]);

  if (!purchase) return <EmptyState icon={<ShoppingBag />} title="Achat introuvable" action={<Button asChild variant="outline"><Link href="/achats">Retour aux achats</Link></Button>} />;
  const cp = counterparties.get(purchase.counterpartyId);
  const cpName = cp ? [cp.firstName, cp.name].filter(Boolean).join(' ') : '';
  const missingPhotos = purchaseMissing(purchase) === 'photos';
  const addPhotos = async (ids: string[]) => {
    try {
      await addPurchasePhotos(purchase.id, ids);
      toast.success('Photo ajoutée à l’achat.');
    } catch (e) { toast.error((e as Error).message); }
  };
  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { renderReceiptPdf } = await import('@/features/purchases/receipt-pdf');
      downloadBlob(`${purchase.number}.pdf`, await renderReceiptPdf({ purchase, counterparty: cp, workshop: w, materials, entries }));
    } catch (e) {
      toast.error(`PDF impossible : ${(e as Error).message}`);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print space-y-5">
        <BackToList href="/achats" label="Achats & récupérations" className="" />
        <PageHeader
          title={<span className="font-mono">{purchase.number}</span>}
          description={<span className="inline-flex flex-wrap items-center gap-2">{PURCHASE_KIND_LABEL[purchase.kind]} · {fmtDate(purchase.at, 'd MMMM yyyy')}{cpName && <> · <Link href={cp && (cp.kind === 'supplier' || cp.kind === 'individual') ? `/fournisseurs/fiche?id=${cp.id}` : `/achats?contrepartie=${purchase.counterpartyId}`} className="text-primary-strong underline-offset-4 hover:underline" title={cp?.kind === 'supplier' ? 'Fiche du fournisseur' : cp?.kind === 'individual' ? 'Fiche du vendeur' : 'Tous les achats de cette contrepartie'}>{cpName}</Link></>}{purchase.cancelledAt && <StatusPill tone="danger">Annulé</StatusPill>}</span>}
          actions={<>
            <Button onClick={downloadPdf} disabled={pdfBusy}>{pdfBusy ? <Loader2 className="animate-spin" /> : <FileDown />} Télécharger le PDF</Button>
            <Button variant="outline" onClick={() => window.print()}><Printer /> Imprimer le {purchase.kind === 'client_material' ? 'bon' : 'reçu'}</Button>
            {!purchase.cancelledAt && (
              <Menu>
                <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Autres actions"><MoreHorizontal /></Button></MenuTrigger>
                <MenuContent>
                  <MenuItem className="text-danger" onSelect={() => setCancelling(true)}><Ban /> Annuler l’achat…</MenuItem>
                </MenuContent>
              </Menu>
            )}
          </>}
        />
        {/* À faire pour cet achat (docs/13 §5) */}
        {missingPhotos && (
          <div className="border border-warning/40 bg-warning-soft p-4 text-[13.5px]">
            <p className="flex items-center gap-2 font-medium"><Camera className="size-4 shrink-0" /> Pas de photo des objets</p>
            <p className="mt-1 text-muted-foreground">Photographiez les bijoux achetés ou reçus : la photo reste avec l’achat, consultable en cas de contrôle ou de réclamation.</p>
            <PhotoPicker className="mt-3" ids={[]} onChange={addPhotos} max={1} label="Ajouter" />
          </div>
        )}
        {purchase.cancelledAt && <p className="border border-danger/30 bg-danger-soft p-3 text-[13.5px] text-danger">Annulé le {fmtDate(purchase.cancelledAt, 'd MMMM yyyy')} : {purchase.cancelReason}. Les contre-mouvements et contre-écritures sont au journal et au livre.</p>}
      </div>

      <PurchaseReceipt purchase={purchase} counterparty={cp} workshop={w} materials={materials} entries={entries} />

      {(purchase.photoBlobIds?.length || cp?.idPhotoBlobId || (purchase.kind === 'supplier' && !purchase.cancelledAt)) ? (
        <div className="no-print">
          <p className="mb-2 text-[13px] font-medium">{purchase.kind === 'supplier' ? 'Facture et photos' : 'Photos'}</p>
          <div className="flex flex-wrap gap-2">
            {purchase.photoBlobIds?.map((b) => <BlobImage key={b} id={b} thumb className="size-24 border object-cover" />)}
            {purchase.kind === 'individual' && cp?.idPhotoBlobId && <BlobImage id={cp.idPhotoBlobId} thumb className="size-24 border object-cover" alt="Pièce d’identité" />}
            {!missingPhotos && !purchase.cancelledAt && <PhotoPicker ids={[]} onChange={addPhotos} max={1} label={purchase.kind === 'supplier' && !purchase.photoBlobIds?.length ? 'Facture' : 'Ajouter'} />}
          </div>
        </div>
      ) : null}

      <ReasonDialog
        open={cancelling}
        onOpenChange={setCancelling}
        title="Annuler cet achat"
        description="Chaque ligne reçoit un contre-mouvement (et une contre-écriture au livre de police). L’achat reste visible, marqué « annulé ». Ressaisissez ensuite l’achat juste."
        confirmLabel="Annuler l’achat"
        onConfirm={async (reason) => {
          await cancelPurchase(purchase.id, reason);
          toast.success('Achat annulé.');
        }}
      />
    </div>
  );
}

'use client';
import { useState } from 'react';
import { Copy, Globe, Link2Off, Mail, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { consignmentState } from '@orfesync/consignment';
import type { Client, ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { publishPortal, unpublishPortal, PORTAL_GRACE_DAYS } from '@/lib/domain/portal';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmDialog } from '@/components/ui/confirm';
import { fmtDate, fmtRelative } from '@/lib/utils';
import { ShopMailDialog } from './shop-mail';

/**
 * Portail boutique : lien secret à partager, mise à jour, retrait d'un clic.
 * « Envoyer à la boutique » : vrai e-mail au nom de l'atelier (bon de dépôt PDF joint, bouton vers le portail).
 */
export function PortalCard({ c, shop, st, pieceCount, depositPdf }: {
  c: ConsignmentRecord;
  shop?: Client;
  st: ReturnType<typeof consignmentState>;
  pieceCount: number;
  depositPdf: () => Promise<Blob>;
}) {
  const [busy, setBusy] = useState(false);
  const [mailing, setMailing] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const url = c.portalPublished ? c.portalUrl : undefined;
  return (
    <Card>
      <CardHeader
        title="Portail boutique"
        icon={<Globe />}
        description={url ? `Lien actif jusqu’au ${fmtDate(c.dueDate)} + ${PORTAL_GRACE_DAYS} j.` : 'Un lien secret, sans compte, pour que la boutique déclare ses ventes.'}
      />
      <CardBody className="space-y-3">
        {url ? (
          <>
            <div className="flex gap-2">
              <Input readOnly value={url} className="font-mono text-[12px]" onFocus={(e) => e.currentTarget.select()} />
              <Button variant="outline" size="icon" aria-label="Copier le lien" onClick={async () => { await navigator.clipboard.writeText(url); toast.success('Lien copié'); }}><Copy /></Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setMailing(true)}><Mail /> Envoyer à la boutique</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => publishPortal(db(), c.id), 'Portail mis à jour')}><RefreshCw /> Mettre à jour</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={async () => {
                if (await confirmDialog({ title: 'Retirer le lien du portail ?', description: 'La boutique ne pourra plus ouvrir le portail ni y déclarer ses ventes. Vous pourrez republier un nouveau lien.', confirmLabel: 'Retirer le lien' })) await run(() => unpublishPortal(db(), c.id), 'Lien retiré');
              }}><Link2Off /> Retirer</Button>
            </div>
            <p className="text-[12.5px] text-muted-foreground">
              {c.portalViewedAt ? `Consulté ${fmtRelative(c.portalViewedAt)}.` : 'Pas encore consulté.'} Publié : nom de l’atelier, n° et dates du dépôt, pièces (photo, réf., désignation, prix public), ventes déclarées. Jamais vos coûts ni vos prix pro.
            </p>
          </>
        ) : (
          <Button disabled={busy || (c.status !== 'active' && c.status !== 'returning')} onClick={() => run(() => publishPortal(db(), c.id), 'Portail publié')}>
            <Globe /> Publier le portail
          </Button>
        )}
      </CardBody>
      <ShopMailDialog mode="deposit" c={c} shop={shop} st={st} pieceCount={pieceCount} pdf={depositPdf} pdfName={`bon-${c.number}.pdf`} open={mailing} onOpenChange={setMailing} />
    </Card>
  );
}

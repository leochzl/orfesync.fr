'use client';
import { useState } from 'react';
import { Copy, Globe, Link2Off, Mail, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import type { Client, ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { publishPortal, unpublishPortal, PORTAL_GRACE_DAYS } from '@/lib/domain/portal';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fmtDate, fmtRelative } from '@/lib/utils';

/** Portail boutique : lien secret à partager, mise à jour, retrait d'un clic. */
export function PortalCard({ c, shop, workshopName }: { c: ConsignmentRecord; shop?: Client; workshopName: string }) {
  const [busy, setBusy] = useState(false);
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
  const mailto = url
    ? `mailto:${encodeURIComponent(shop?.email ?? '')}?subject=${encodeURIComponent(`Dépôt ${c.number} — ${workshopName}`)}&body=${encodeURIComponent(
        `Bonjour,\n\nVoici le lien privé du dépôt n° ${c.number} : vous y trouverez la liste des pièces et pourrez indiquer chaque vente d’un geste (bouton « Vendue »).\n\n${url}\n\nCe lien est personnel, merci de ne pas le diffuser.\n\n${workshopName}`,
      )}`
    : undefined;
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
              {mailto && <Button asChild size="sm" variant="outline"><a href={mailto}><Mail /> Envoyer par e-mail</a></Button>}
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => publishPortal(db(), c.id), 'Portail mis à jour')}><RefreshCw /> Mettre à jour</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => confirm('Retirer le lien ? La boutique ne pourra plus l’ouvrir.') && run(() => unpublishPortal(db(), c.id), 'Lien retiré')}><Link2Off /> Retirer</Button>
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
    </Card>
  );
}

'use client';
import { useState } from 'react';
import { Copy, Eye, ExternalLink, Link2Off, Mail, RefreshCw, Store } from 'lucide-react';
import { toast } from 'sonner';
import type { consignmentState } from '@orfesync/consignment';
import type { Client, ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { publishCatalog, unpublishCatalog, unpublishPortal, PORTAL_GRACE_DAYS } from '@/lib/domain/portal';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/input';
import { confirmDialog } from '@/components/ui/confirm';
import { fmtDate, fmtRelative } from '@/lib/utils';
import { useWorkshop } from '@/lib/hooks';
import { saveWorkshop } from '@/lib/domain/workshop';
import { CatalogMailDialog } from './catalog/catalog-mail';
import { CatalogPreview } from './catalog/catalog-preview';

/**
 * Catalogue de dépôt (docs/15_CATALOGUE_DEPOT.md) : aperçu, envoi à la boutique (e-mail au nom de l'atelier),
 * liens du catalogue public et de la page de gestion, mise à jour et retrait d'un clic.
 */
export function PortalCard({ c, shop, st, pieceCount, depositPdf, mailOpen, onMailOpenChange }: {
  c: ConsignmentRecord;
  shop?: Client;
  st: ReturnType<typeof consignmentState>;
  pieceCount: number;
  depositPdf: () => Promise<Blob>;
  mailOpen: boolean;
  onMailOpenChange: (v: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const w = useWorkshop();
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
  const catalogUrl = c.catalogUrl;
  const manageUrl = c.portalPublished ? c.portalUrl : undefined;
  const live = c.status === 'active' || c.status === 'returning';
  return (
    <Card>
      <CardHeader
        title="Catalogue boutique"
        icon={<Store />}
        description={catalogUrl ? `Liens actifs jusqu’au ${fmtDate(c.dueDate)} + ${PORTAL_GRACE_DAYS} j.` : 'Une belle page à vos couleurs : les pièces du dépôt en photos, leurs déclinaisons et leurs prix.'}
      />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button disabled={!live} onClick={() => onMailOpenChange(true)}><Mail /> Envoyer le catalogue</Button>
          <Button variant="outline" onClick={() => setPreview(true)}><Eye /> Voir le catalogue</Button>
        </div>

        {c.catalogSentAt && (
          <p className="text-[13px] text-muted-foreground">Envoyé {fmtRelative(c.catalogSentAt)}{c.catalogSentTo ? ` à ${c.catalogSentTo}` : ''}.</p>
        )}

        {catalogUrl && (
          <div className="space-y-2.5 border-t pt-4">
            <LinkRow label="Catalogue public" hint={c.catalogViewedAt ? `vu ${fmtRelative(c.catalogViewedAt)}` : 'pas encore consulté'} url={catalogUrl} />
            {manageUrl ? (
              <LinkRow label="Gestion (boutique)" hint={c.portalViewedAt ? `vue ${fmtRelative(c.portalViewedAt)}` : 'pas encore consultée'} url={manageUrl} />
            ) : (
              <p className="text-[12.5px] text-muted-foreground">Pas de page de gestion : cochez « Joindre l’accès gestion » à l’envoi pour que la boutique indique ses ventes elle-même.</p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => publishCatalog(db(), c.id), 'Catalogue mis à jour')}><RefreshCw /> Mettre à jour</Button>
              {manageUrl && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={async () => {
                  if (await confirmDialog({ title: 'Retirer l’accès gestion ?', description: 'La boutique ne pourra plus indiquer ses ventes. Le catalogue public reste en ligne.', confirmLabel: 'Retirer l’accès' })) await run(() => unpublishPortal(db(), c.id), 'Accès gestion retiré');
                }}><Link2Off /> Retirer l’accès gestion</Button>
              )}
              <Button size="sm" variant="ghost" disabled={busy} onClick={async () => {
                if (await confirmDialog({ title: 'Retirer le catalogue ?', description: 'Le catalogue et la page de gestion ne s’ouvriront plus. Vous pourrez republier de nouveaux liens.', confirmLabel: 'Tout retirer' })) await run(() => unpublishCatalog(db(), c.id), 'Liens retirés');
              }}><Link2Off /> Tout retirer</Button>
            </div>
          </div>
        )}

        <Checkbox
          checked={c.catalogShowWeight === true}
          onChange={async (e) => {
            await db().update('consignments', c.id, { catalogShowWeight: e.target.checked });
            if (catalogUrl) void publishCatalog(db(), c.id).catch(() => {});
          }}
          label="Afficher le poids indicatif des déclinaisons"
        />
        <Checkbox
          checked={w?.notifyPortalSales !== false}
          onChange={async (e) => {
            await saveWorkshop(db(), { notifyPortalSales: e.target.checked });
            if (c.portalPublished) void publishCatalog(db(), c.id).catch(() => {});
          }}
          label="M’envoyer un e-mail à chaque vente indiquée par une boutique (tous les dépôts)"
        />
        <p className="text-[12.5px] text-muted-foreground">Publié : nom, logo et couleur de l’atelier, modèles du dépôt (photos, description), déclinaisons et prix publics. Jamais vos coûts, vos prix pro ni la commission.</p>
      </CardBody>
      <CatalogMailDialog c={c} shop={shop} st={st} pieceCount={pieceCount} depositPdf={depositPdf} open={mailOpen} onOpenChange={onMailOpenChange} onPreview={() => setPreview(true)} />
      {preview && <CatalogPreview c={c} onClose={() => setPreview(false)} />}
    </Card>
  );
}

function LinkRow({ label, hint, url }: { label: string; hint: string; url: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{label} <span className="font-normal text-muted-foreground">· {hint}</span></p>
        <p className="truncate font-mono text-[11.5px] text-muted-foreground">{url}</p>
      </div>
      <Button variant="ghost" size="icon" aria-label={`Copier le lien : ${label}`} onClick={async () => { await navigator.clipboard.writeText(url); toast.success('Lien copié'); }}><Copy /></Button>
      <Button variant="ghost" size="icon" asChild><a href={url} target="_blank" rel="noopener" aria-label={`Ouvrir : ${label}`}><ExternalLink /></a></Button>
    </div>
  );
}

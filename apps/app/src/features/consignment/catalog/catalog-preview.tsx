'use client';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { CatalogPayload } from '@orfesync/consignment';
import type { ConsignmentRecord } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { catalogPreview } from '@/lib/domain/portal';
import { CatalogView } from './catalog-view';

/**
 * Aperçu du catalogue dans l'app (docs/15_CATALOGUE_DEPOT.md §9) : la même page, construite depuis les données
 * locales (photos de l'appareil). Rien n'est publié ; marche aussi en mode démonstration.
 */
export function CatalogPreview({ c, onClose }: { c: ConsignmentRecord; onClose: () => void }) {
  const [payload, setPayload] = useState<CatalogPayload | null>(null);
  useEffect(() => {
    let alive = true;
    void catalogPreview(db(), c).then((p) => alive && setPayload(p));
    return () => {
      alive = false;
    };
  }, [c]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[role="dialog"]') && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[45] overflow-y-auto overscroll-contain bg-background print:static print:overflow-visible" role="region" aria-label="Aperçu du catalogue">
      {payload ? (
        <CatalogView payload={payload} soldRefs={payload.sold.map((s) => s.ref)} mode="preview" onClose={onClose} />
      ) : (
        <div className="grid min-h-dvh place-items-center text-muted-foreground"><Loader2 className="animate-spin" /></div>
      )}
    </div>
  );
}

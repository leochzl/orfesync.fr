'use client';
/**
 * Publication du catalogue depuis n'importe quel écran (Modèles, fiche modèle, Produits du site) :
 * un seul bouton, la même progression (photos), les mêmes messages.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Check, Circle, ExternalLink, Loader2, Send } from 'lucide-react';
import { toast } from 'sonner';
import type { Model } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { publishSiteCatalog } from '@/lib/site-publish';
import { setOnline } from '@/lib/domain/eshop';
import { isDemo } from '@/lib/demo/mode';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import { cn, fmtRelative } from '@/lib/utils';
import { useHasSiteOffer, useMySite } from './use-my-site';
import { useCatalogChanges, useGroupChanges } from './site-overview';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** Publier le catalogue : bouton + progression des photos. */
export function usePublishCatalog() {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const load = useMySite((s) => s.load);
  const publish = async () => {
    setProgress({ done: 0, total: 0 });
    try {
      const r = await publishSiteCatalog(db(), (done, total) => setProgress({ done, total }));
      toast.success(`Catalogue publié : ${plural(r.products, 'produit', 'produits')} sur le site.`);
      if (r.photosFailed) toast.warning(`${plural(r.photosFailed, 'photo n’a pas pu être envoyée', 'photos n’ont pas pu être envoyées')} : republiez une fois bien connectée.`);
      void load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProgress(null);
    }
  };
  const label = progress ? (progress.total ? `Photos ${progress.done} / ${progress.total}` : 'Préparation…') : 'Publier';
  return { publish, progress, label };
}

/** Site chargé si l'offre est là (pour les écrans hors « Mon site »). */
function useSiteIfOffer() {
  const offer = useHasSiteOffer() && !isDemo();
  const { site, status, load } = useMySite();
  useEffect(() => { if (offer && status === 'idle') void load(); }, [offer, status, load]);
  return offer ? site : null;
}

/** Bandeau « modifications à publier » (liste des modèles). Rien sans l'offre ni sans changement. */
export function SitePublishBar() {
  const site = useSiteIfOffer();
  const changes = useCatalogChanges(site);
  const groupChanges = useGroupChanges(site);
  const { publish, progress, label } = usePublishCatalog();
  if (!site || (!changes && !groupChanges)) return null;
  const first = site.catalog?.source !== 'app';
  return (
    <div className="flex flex-wrap items-center gap-2 border border-lav-200 bg-lav-50/70 px-3 py-2 text-[13.5px]">
      <Send className="size-4 shrink-0 text-lav-600" />
      <span className="mr-auto">{first ? <>Votre catalogue n’est pas encore publié sur le site : <b>{plural(changes, 'modèle en ligne', 'modèles en ligne')}</b>.</> : !changes ? <><b>Catégories ou collections modifiées</b> depuis la dernière publication.</> : <><b>{plural(changes, 'modèle en ligne modifié', 'modèles en ligne modifiés')}</b> depuis la dernière publication.</>}</span>
      <Button size="sm" disabled={!!progress} onClick={() => void publish()}>{progress ? <Loader2 className="animate-spin" /> : <Send />} {progress ? label : 'Publier sur le site'}</Button>
    </div>
  );
}

/**
 * Fiche modèle : « Sur mon site » (offre Site) ou « Boutique en ligne » (Squarespace…) — l'interrupteur En ligne,
 * ce qui manque pour bien vendre, et la publication.
 */
export function ModelOnlineCard({ model, hasPrice, available }: { model: Model; hasPrice: boolean; available: number }) {
  const site = useSiteIfOffer();
  const changes = useCatalogChanges(site);
  const { publish, progress, label } = usePublishCatalog();
  const online = !!model.online;
  const checks: [boolean, string, string?][] = [
    [model.photoBlobIds.length > 0, model.photoBlobIds.length > 1 ? `${model.photoBlobIds.length} photos` : model.photoBlobIds.length ? '1 photo (plusieurs angles, c’est mieux)' : 'Photo', model.photoBlobIds.length ? undefined : 'ajoutez au moins une photo'],
    [hasPrice, 'Prix public', hasPrice ? undefined : 'sans prix public, le modèle n’est pas publié'],
    [!!model.description?.trim(), 'Description', model.description?.trim() ? undefined : 'quelques lignes : matière, inspiration, entretien'],
    [available > 0, available ? `${plural(available, 'pièce disponible', 'pièces disponibles')} à l’atelier` : 'Disponibilité', available ? undefined : 'affiché « épuisé » sur le site'],
  ];
  const stale = !!site && online && site.catalog?.source === 'app' && model.updatedAt > site.catalog.publishedAt;
  const toggle = (v: boolean) => void setOnline(db(), [model.id], v)
    .then(() => toast(v ? (site ? 'Modèle en ligne : publiez pour le voir sur le site.' : 'Modèle en ligne.') : 'Modèle retiré de la vente en ligne.', { duration: 6000, action: { label: 'Annuler', onClick: () => void setOnline(db(), [model.id], !v) } }))
    .catch((e) => toast.error((e as Error).message));

  return (
    <Card>
      <CardHeader title={site ? 'Sur mon site' : 'Vente en ligne'}
        description={online ? (site ? (stale ? 'Modifié depuis la dernière publication.' : site.catalog?.source === 'app' ? `Catalogue publié ${fmtRelative(site.catalog.publishedAt)}.` : 'Catalogue pas encore publié.') : 'Partira avec le prochain export de la boutique.') : 'Ce modèle n’est pas proposé en ligne.'}
        action={<Switch checked={online} onCheckedChange={toggle} label={<span className="text-[13.5px] font-medium">En ligne</span>} />} />
      {online && (
        <CardBody className="space-y-3 border-t pt-4">
          <ul className="grid gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-2">
            {checks.map(([ok, title, hint]) => (
              <li key={title} className="flex items-start gap-2">
                {ok ? <Check className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-warning" />}
                <span className={cn(!ok && 'text-warning')}>{title}{hint ? <span className="text-muted-foreground"> — {hint}</span> : null}</span>
              </li>
            ))}
          </ul>
          {site && (
            <div className="flex flex-wrap gap-2">
              {(stale || changes > 0) && <Button size="sm" disabled={!!progress} onClick={() => void publish()}>{progress ? <Loader2 className="animate-spin" /> : <Send />} {progress ? label : 'Publier sur le site'}</Button>}
              <Button size="sm" variant="outline" asChild><a href={site.status === 'live' ? `${site.urls.primary}/shop` : site.urls.preview} target="_blank" rel="noreferrer"><ExternalLink /> {site.status === 'live' ? 'Voir la boutique' : 'Voir l’aperçu'}</a></Button>
              <Button size="sm" variant="ghost" asChild><Link href="/site/produits">Tous les produits en ligne</Link></Button>
            </div>
          )}
        </CardBody>
      )}
    </Card>
  );
}

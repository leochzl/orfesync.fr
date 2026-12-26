'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ImageOff, Loader2, Send, Shapes } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable, useWorkshop } from '@/lib/hooks';
import { eshopModels, setOnline } from '@/lib/domain/eshop';
import { eshopPhotoIds } from '@/lib/eshop-photos';
import { usePublishCatalog } from './site-publish';
import { useGroupChanges } from './site-overview';
import type { MySite } from '@/lib/site-api';
import { Badge, Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/input';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { cn, fmtDate, fmtRelative, money } from '@/lib/utils';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

/** Catalogue du site : modèles « En ligne » (même réglage que la boutique en ligne et la fiche modèle) et publication. */
export function SiteCatalogTab({ site }: { site: MySite }) {
  const w = useWorkshop();
  const models = useTable('models');
  const variants = useTable('variants');
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const rows = useMemo(() => eshopModels(db()), [models, variants, pieces, movements, w]); // eslint-disable-line react-hooks/exhaustive-deps
  const online = rows.filter((r) => r.model.online);
  const [filter, setFilter] = useUrlParam<'online' | 'all'>('filtre', 'online');
  const [q, setQ] = useState('');
  const shown = rows.filter((r) => (filter === 'all' || r.model.online) && matches(`${r.model.name} ${r.model.collection ?? ''}`, q));
  const noPrice = online.filter((r) => !r.variants.some((v) => v.pricePublicCents > 0));
  const noPhoto = online.filter((r) => !eshopPhotoIds(db(), r.model.id).length);
  const groupChanges = useGroupChanges(site);
  const changedSince = site.catalog?.source === 'app' ? groupChanges || online.some((r) => r.model.updatedAt > site.catalog!.publishedAt) : true;

  const { publish, progress } = usePublishCatalog();
  const toggle = (id: string, v: boolean) => void setOnline(db(), [id], v).catch((e) => toast.error((e as Error).message));

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Publier le catalogue" description="Les modèles « En ligne », avec leur prix public et les pièces disponibles à l’atelier (ni en dépôt, ni au salon, ni réservées). Jamais vos prix pro ni vos coûts." />
        <CardBody className="space-y-3">
          <p className="text-[13.5px]">
            {site.catalog?.source === 'app'
              ? <>Dernière publication {fmtRelative(site.catalog.publishedAt)} ({fmtDate(site.catalog.publishedAt)}) : {plural(site.catalog.products, 'produit', 'produits')}. Après chaque commande intégrée, il se republie tout seul.</>
              : site.catalog?.source === 'import'
                ? <>Le site montre pour l’instant un <b>aperçu repris de votre ancienne boutique</b>. Publiez votre catalogue pour le remplacer.</>
                : <>Rien de publié pour l’instant.</>}
          </p>
          {(noPrice.length > 0 || noPhoto.length > 0) && (
            <ul className="space-y-1 text-[12.5px] text-warning">
              {noPrice.length > 0 && <li>{plural(noPrice.length, 'modèle en ligne sans prix public', 'modèles en ligne sans prix public')}, non publié{noPrice.length > 1 ? 's' : ''} : <ModelLinks rows={noPrice} /></li>}
              {noPhoto.length > 0 && <li>{plural(noPhoto.length, 'modèle en ligne sans photo', 'modèles en ligne sans photo')} : <ModelLinks rows={noPhoto} /></li>}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={!online.length || !!progress} variant={changedSince ? 'default' : 'outline'} onClick={() => void publish()}>
              {progress ? <Loader2 className="animate-spin" /> : <Send />} Publier le catalogue
            </Button>
            {progress && <span className="text-[13px] text-muted-foreground">{progress.total ? `Photos : ${progress.done} / ${progress.total}` : 'Préparation…'}</span>}
            {!online.length && <span className="text-[13px] text-muted-foreground">Mettez d’abord des modèles en ligne ci-dessous.</span>}
            <Button variant="ghost" asChild className="ml-auto"><Link href="/modeles/categories">Catégories &amp; collections</Link></Button>
            <Button variant="ghost" asChild><Link href="/modeles?vue=en-ligne">Gérer dans Modèles</Link></Button>
          </div>
        </CardBody>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState icon={<Shapes />} title="Aucun modèle" description="Créez vos modèles, ou importez le catalogue de votre boutique." action={<Button asChild variant="outline"><Link href="/modeles">Mes modèles</Link></Button>} />
        ) : (
          <>
            <div className="space-y-2 border-b px-4 py-3">
              <FilterChips label="Modèles" value={filter} onChange={setFilter} options={[{ value: 'online', label: 'En ligne', count: online.length }, { value: 'all', label: 'Tous', count: rows.length }]} />
              <SearchInput value={q} onChange={setQ} placeholder="Modèle, collection…" className="w-full sm:max-w-sm" />
            </div>
            <ul className="divide-y">
              {shown.map((r) => (
                <li key={r.model.id} className="flex items-center gap-3 px-4 py-2.5 pointer-coarse:py-3">
                  <Switch checked={!!r.model.online} onCheckedChange={(v) => toggle(r.model.id, v)} label={<span className="sr-only">En ligne</span>} />
                  <Link href={`/modeles/fiche?id=${r.model.id}`} className="min-w-0 flex-1 hover:underline">
                    <span className="block truncate font-medium">{r.model.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-muted-foreground">
                      {r.model.collection && <span>{r.model.collection}</span>}
                      {r.maxPrice > 0 ? <span className="font-mono">{r.minPrice === r.maxPrice ? money(r.minPrice) : `${money(r.minPrice)}+`}</span> : <span className={cn(r.model.online && 'text-warning')}>sans prix public</span>}
                      <span className={cn(r.stock ? '' : r.model.online ? 'text-warning' : '')}>{r.stock ? `${r.stock} dispo` : 'épuisé'}</span>
                      {r.model.online && !eshopPhotoIds(db(), r.model.id).length && <span className="inline-flex items-center gap-1 text-warning"><ImageOff className="size-3" /> sans photo</span>}
                    </span>
                  </Link>
                  {r.model.online && <Badge tone="success" className="max-sm:hidden">En ligne</Badge>}
                </li>
              ))}
            </ul>
            {shown.length === 0 && <EmptyState title="Aucun modèle ici" action={<Button variant="outline" onClick={() => { setQ(''); setFilter('all'); }}>Voir tous les modèles</Button>} />}
          </>
        )}
      </Card>
    </div>
  );
}

/** Les premiers modèles concernés, chacun ouvrant sa fiche (là où on corrige). */
function ModelLinks({ rows }: { rows: { model: { id: string; name: string } }[] }) {
  return (
    <>
      {rows.slice(0, 4).map((r, i) => <span key={r.model.id}>{i > 0 && ', '}<Link href={`/modeles/fiche?id=${r.model.id}`} className="underline hover:text-foreground">{r.model.name}</Link></span>)}
      {rows.length > 4 && ` et ${rows.length - 4} autre${rows.length - 4 > 1 ? 's' : ''}`}.
    </>
  );
}

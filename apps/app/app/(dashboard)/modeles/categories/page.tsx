'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, MoreHorizontal, Pencil, Plus, RotateCcw, Shapes, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { useUrlParam } from '@/lib/url-state';
import { isDemo } from '@/lib/demo/mode';
import { categoriesOf, collectionsOf, inGroup, moveGroup, removedBuiltins, restoreBuiltins, setGroupHidden, type GroupKind, type GroupView } from '@/lib/domain/catalog-groups';
import { useHasSiteOffer } from '@/features/site/use-my-site';
import { SitePublishBar } from '@/features/site/site-publish';
import { DeleteGroupDialog, GroupDialog } from '@/features/catalog/group-dialogs';
import { BlobImage } from '@/components/photo-picker';
import { StatusPill } from '@/components/metal';
import { BackToList } from '@/components/ui/list-tools';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FilterChips } from '@/components/ui/filter-chips';
import { Switch } from '@/components/ui/input';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/ui/overlay';
import { cn } from '@/lib/utils';

export default function Page() {
  return <Suspense><GroupsPage /></Suspense>;
}

const fail = (e: unknown) => void toast.error((e as Error).message);

function GroupsPage() {
  const groups = useTable('catalogGroups');
  const models = useTable('models');
  const siteOffer = useHasSiteOffer() && !isDemo();
  const [tab, setTab] = useUrlParam<string>('onglet', 'categories');
  const kind: GroupKind = tab === 'collections' ? 'collection' : 'category';
  const categories = useMemo(() => categoriesOf(groups, models), [groups, models]);
  const collections = useMemo(() => collectionsOf(groups, models), [groups, models]);
  const list = kind === 'category' ? categories : collections;
  const counts = useMemo(() => new Map(list.map((g) => {
    const mine = models.filter((m) => !m.archived && inGroup(m, g));
    return [g.key, { all: mine.length, online: mine.filter((m) => m.online).length }];
  })), [list, models]);
  const [editing, setEditing] = useState<{ kind: GroupKind; group?: GroupView }>();
  const [deleting, setDeleting] = useState<GroupView>();
  const removed = removedBuiltins(groups).filter((g) => !categories.some((c) => c.key === g.builtin));
  const category = kind === 'category';
  const add = () => setEditing({ kind });

  return (
    <div className="space-y-4">
      <BackToList path="/modeles" label="Modèles" />
      <PageHeader
        title="Catégories & collections"
        description={siteOffer ? 'Le rangement de vos modèles, et le menu de votre boutique.' : 'Le rangement de vos modèles.'}
        actions={<Button onClick={add}><Plus /> {category ? 'Nouvelle catégorie' : 'Nouvelle collection'}</Button>}
      />
      {siteOffer && <SitePublishBar />}
      <FilterChips label="Type de rangement" value={category ? 'categories' : 'collections'} onChange={setTab} options={[
        { value: 'categories', label: 'Catégories', count: categories.length },
        { value: 'collections', label: 'Collections', count: collections.length },
      ]} />
      <p className="text-[13px] text-muted-foreground">
        {category ? 'Le type de bijou : bague, collier…' : 'Vos séries et saisons : « Été 2027 », « Marée »…'}
        {siteOffer ? ' L’ordre de la liste est celui du site ; seules celles qui ont un modèle en ligne y paraissent. ' : ' '}
        Désactivée, elle n’est plus proposée dans les fiches{siteOffer ? ' et disparaît du site, mais ses modèles restent en vente' : ''}.
      </p>
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<Shapes />} title={category ? 'Aucune catégorie' : 'Aucune collection pour l’instant'}
            description={category ? undefined : 'Créez-en une, puis rangez-y vos modèles depuis leur fiche, ou plusieurs à la fois depuis la liste des modèles.'}
            action={<Button onClick={add}><Plus /> {category ? 'Ajouter une catégorie' : 'Créer ma première collection'}</Button>} />
        ) : (
          <ul className="divide-y">
            {list.map((g, i) => {
              const n = counts.get(g.key) ?? { all: 0, online: 0 };
              return (
                <li key={g.key} className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4">
                  <div className="flex shrink-0 flex-col">
                    {([[-1, ArrowUp, 'Monter', i === 0], [1, ArrowDown, 'Descendre', i === list.length - 1]] as const).map(([by, Icon, label, off]) => (
                      <button key={by} type="button" disabled={off} aria-label={`${label} « ${g.name} »`} onClick={() => void moveGroup(db(), kind, g.key, by).catch(fail)}
                        className="grid h-6 w-8 place-items-center text-muted-foreground hover:text-foreground disabled:opacity-25 pointer-coarse:h-8 pointer-coarse:w-9"><Icon className="size-3.5" /></button>
                    ))}
                  </div>
                  {g.photoBlobId && <span className="size-11 shrink-0 overflow-hidden border bg-muted"><BlobImage id={g.photoBlobId} thumb className="size-full object-cover" /></span>}
                  <div className={cn('min-w-0 flex-1', g.hidden && 'opacity-60')}>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <button type="button" className="min-w-0 truncate text-left font-medium hover:underline" onClick={() => setEditing({ kind, group: g })}>{g.name}</button>
                      {g.hidden && <StatusPill>Désactivée</StatusPill>}
                      {g.past && <StatusPill tone="warning">Collection passée</StatusPill>}
                    </div>
                    <p className="flex flex-wrap gap-x-2 text-[12.5px] text-muted-foreground">
                      {n.all ? <Link href={category ? `/modeles?categorie=${encodeURIComponent(g.key)}` : `/modeles?collection=${encodeURIComponent(g.name)}`} className="underline hover:text-foreground">{n.all} modèle{n.all > 1 ? 's' : ''}</Link> : <span>Aucun modèle</span>}
                      {siteOffer && n.all > 0 && <span>{n.online} en ligne</span>}
                      {siteOffer && <span className="truncate font-mono max-sm:hidden">{category ? '/shop/' : g.past ? '/archives#' : '/collections/'}{g.slug}</span>}
                    </p>
                  </div>
                  <Switch checked={!g.hidden} onCheckedChange={(on) => void setGroupHidden(db(), g, !on).catch(fail)} label={<span className="sr-only">« {g.name} » active</span>} />
                  <Menu>
                    <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions sur « ${g.name} »`}><MoreHorizontal /></Button></MenuTrigger>
                    <MenuContent>
                      <MenuItem onSelect={() => setEditing({ kind, group: g })}><Pencil />Modifier</MenuItem>
                      <MenuItem className="text-danger" onSelect={() => setDeleting(g)}><Trash2 />Supprimer</MenuItem>
                    </MenuContent>
                  </Menu>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {category && removed.length > 0 && (
        <Button variant="ghost" size="sm" onClick={() => void restoreBuiltins(db()).catch(fail)}><RotateCcw /> Remettre les catégories d’origine supprimées ({removed.length})</Button>
      )}
      {editing && <GroupDialog key={editing.group?.key ?? 'new'} kind={editing.kind} group={editing.group} siteOffer={siteOffer} onClose={() => setEditing(undefined)} />}
      {deleting && <DeleteGroupDialog key={deleting.key} group={deleting} others={list.filter((g) => g.key !== deleting.key)} count={models.filter((m) => inGroup(m, deleting)).length} onClose={() => setDeleting(undefined)} />}
    </div>
  );
}

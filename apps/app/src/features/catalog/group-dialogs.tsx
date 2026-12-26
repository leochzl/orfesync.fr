'use client';
import { useState } from 'react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { createGroup, deleteGroup, saveGroup, type GroupKind, type GroupView } from '@/lib/domain/catalog-groups';
import { PhotoPicker } from '@/components/photo-picker';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Checkbox, Field, Input, NativeSelect, Textarea } from '@/components/ui/input';

/** Créer ou modifier une catégorie ou une collection. Les champs du site n'apparaissent qu'avec l'offre Site. */
export function GroupDialog({ kind, group, siteOffer, onClose }: { kind: GroupKind; group?: GroupView; siteOffer: boolean; onClose: () => void }) {
  const category = kind === 'category';
  const [name, setName] = useState(group?.name ?? '');
  const [plural, setPlural] = useState(group && group.plural !== group.name ? group.plural : '');
  const [slug, setSlug] = useState(group?.slug ?? '');
  const [description, setDescription] = useState(group?.description ?? '');
  const [photo, setPhoto] = useState(group?.photoBlobId);
  const [past, setPast] = useState(!!group?.past);
  const submit = async () => {
    // Nom changé sans toucher au pluriel : l'ancien pluriel ne correspond plus
    const stale = !!group && name.trim() !== group.name && plural === group.plural;
    const input = { name, plural: stale ? '' : plural, slug, description, photoBlobId: photo, past };
    try {
      if (group) await saveGroup(db(), group, input);
      else await createGroup(db(), kind, input);
      toast.success(category ? 'Catégorie enregistrée' : 'Collection enregistrée');
      onClose();
    } catch (e) { toast.error((e as Error).message); }
  };
  const title = group ? `Modifier « ${group.name} »` : category ? 'Nouvelle catégorie' : 'Nouvelle collection';
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent title={title} description={group && !category ? 'Le nouveau nom est repris sur tous ses modèles.' : undefined}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <Field label="Nom"><Input autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder={category ? 'Manchette' : 'Été 2027'} /></Field>
          {category && siteOffer && <Field label="Nom au pluriel" hint="Affiché dans le menu du site. Vide : le nom."><Input maxLength={80} value={plural} onChange={(e) => setPlural(e.target.value)} placeholder="Manchettes" /></Field>}
          {!category && siteOffer && (
            <>
              <Field label="Description" hint="En tête de la page de la collection."><Textarea value={description} maxLength={4000} onChange={(e) => setDescription(e.target.value)} /></Field>
              <Field label="Photo" hint="Vide : la photo de son premier modèle."><PhotoPicker ids={photo ? [photo] : []} onChange={(ids) => setPhoto(ids[0])} max={1} /></Field>
              <div>
                <Checkbox checked={past} onChange={(e) => setPast(e.target.checked)} label="Collection passée" />
                <p className="mt-1 text-xs text-muted-foreground">Montrée dans la page Archives du site : ses modèles ne s’achètent plus en ligne.</p>
              </div>
            </>
          )}
          {siteOffer && (
            <Field label="Adresse sur le site" hint={group ? 'La changer casse les liens déjà partagés.' : 'Vide : déduite du nom.'}>
              <div className="flex items-center gap-2"><span className="shrink-0 font-mono text-[13px] text-muted-foreground">{category ? '/shop/' : '/collections/'}</span><Input className="min-w-0 font-mono" value={slug} onChange={(e) => setSlug(e.target.value)} /></div>
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" disabled={!name.trim()}>{group ? 'Enregistrer' : 'Créer'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Supprimer : on dit où vont les modèles (jamais supprimés). « Annuler » pendant 8 s. */
export function DeleteGroupDialog({ group, others, count, onClose }: { group: GroupView; others: GroupView[]; count: number; onClose: () => void }) {
  const category = group.kind === 'category';
  const [to, setTo] = useState(category ? (others.find((g) => g.key === 'autre') ?? others[0])?.key ?? '' : '');
  const models = `${count} modèle${count > 1 ? 's' : ''}`;
  const submit = async () => {
    try {
      const undo = await deleteGroup(db(), group, count ? others.find((g) => g.key === to) : undefined);
      toast(`${category ? 'Catégorie' : 'Collection'} « ${group.name} » supprimée.`, { duration: 8000, action: { label: 'Annuler', onClick: () => void undo() } });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent title={`Supprimer « ${group.name} » ?`} description={count ? `${models} y ${count > 1 ? 'sont rangés' : 'est rangé'} (archivés compris). Aucun modèle n’est supprimé.` : 'Aucun modèle n’y est rangé.'}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          {count > 0 && (
            <Field label="Ranger ces modèles dans">
              <NativeSelect value={to} onChange={(e) => setTo(e.target.value)}>
                {!category && <option value="">Aucune collection</option>}
                {others.map((g) => <option key={g.key} value={g.key}>{g.name}</option>)}
              </NativeSelect>
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
            <Button type="submit" variant="danger">Supprimer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

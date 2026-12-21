'use client';
/**
 * Images du site : choisies parmi les photos des modèles (blobs locaux) ou ajoutées, puis copiées sur le stockage
 * public (`publicPhotoUrl`, adresse = empreinte du contenu). Un logo (`background` précisé) garde sa transparence :
 * PNG réduit, envoyé tel quel ; `background` ne sert plus qu'à l'aperçu dans l'app.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { LocalStore } from '@orfesync/db-local';
import type { SiteImage } from '@orfesync/site-kit';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { saveDataUrl, savePhoto } from '@/lib/blobs';
import { publicPhotoUrl } from '@/lib/eshop-photos';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/overlay';
import { cn } from '@/lib/utils';

export type ImageBackground = '#ffffff' | '#000000';

/** Logo en PNG réduit (transparence conservée). */
async function toPng(source: Blob, max = 1200): Promise<string> {
  const bmp = await createImageBitmap(source);
  try {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally {
    bmp.close();
  }
}

const dataUrlBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob();

/** Adresse publique d'une photo locale (posée sur `background` si précisé). */
export async function publicUrlOfBlob(store: LocalStore, blobId: string, background?: ImageBackground): Promise<SiteImage> {
  let id = blobId;
  const b = store.get('blobs', blobId);
  if (!b?.data) throw new Error('Photo pas encore reçue sur cet appareil.');
  const alpha = !!background && !b.data.startsWith('data:image/jpeg');
  if (alpha && !b.data.startsWith('data:image/png')) id = await saveDataUrl(store, await toPng(await dataUrlBlob(b.data)), b.name);
  const url = await publicPhotoUrl(store, id, { alpha });
  if (!url) throw new Error('Envoi de la photo impossible (connexion ou stockage). Réessayez.');
  const size = await imageSize(store.get('blobs', id)?.data);
  return { url, ...(size ? size : {}) };
}

async function imageSize(dataUrl?: string): Promise<{ w: number; h: number } | undefined> {
  if (!dataUrl) return undefined;
  try {
    const bmp = await createImageBitmap(await dataUrlBlob(dataUrl));
    const out = { w: bmp.width, h: bmp.height };
    bmp.close();
    return out;
  } catch {
    return undefined;
  }
}

/**
 * Image reprise d'un autre site (adresse externe) : téléchargée par le navigateur, gardée comme photo locale
 * (optimisée, 1500 px), puis copiée sur le stockage public.
 */
export async function copyExternalImage(store: LocalStore, img: SiteImage, background?: ImageBackground): Promise<SiteImage> {
  const r = await fetch(img.url, { mode: 'cors', credentials: 'omit' });
  if (!r.ok) throw new Error(`Image illisible (${r.status})`);
  const file = await r.blob();
  if (!file.type.startsWith('image/') && file.type !== 'application/octet-stream') throw new Error('Ce n’est pas une image.');
  const name = decodeURIComponent(new URL(img.url).pathname.split('/').pop() ?? '') || undefined;
  const blobId = background && file.type !== 'image/jpeg' ? await saveDataUrl(store, await toPng(file), name) : await savePhoto(store, file, name);
  const out = await publicUrlOfBlob(store, blobId, background);
  return { ...out, ...(img.alt ? { alt: img.alt } : {}) };
}

// ------------------------------------------------------------------ choix d'une image

const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name);

/** Fichiers glissés depuis le Finder ou le bureau : gardés comme photos locales, puis `onIds`. */
function useFileDrop(onIds: (ids: string[]) => void, { multiple = true, disabled = false } = {}) {
  const [dropping, setDropping] = useState(false);
  const props = {
    onDragOver: (e: React.DragEvent) => { if (!disabled && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); },
    onDrop: async (e: React.DragEvent) => {
      const files = [...e.dataTransfer.files].filter(isImageFile);
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      setDropping(false);
      if (!files.length) { toast.error('Déposez une image (JPEG, PNG, WebP, HEIC).'); return; }
      const ids: string[] = [];
      for (const f of multiple ? files : files.slice(0, 1)) {
        try { ids.push(await savePhoto(db(), f, f.name)); } catch { toast.error(`Photo illisible : ${f.name}`); }
      }
      if (ids.length) onIds(ids);
    },
  };
  return { dropping, props };
}

/** Dernière valeur connue (pour « Annuler » après un retrait). */
function useLatest<T>(v: T) {
  const r = useRef(v);
  useEffect(() => { r.current = v; }, [v]);
  return r;
}

function PickerDialog({ open, onOpenChange, onPick, multiple }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (blobIds: string[]) => void; multiple?: boolean }) {
  const models = useTable('models');
  const blobs = useTable('blobs');
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const thumbs = useMemo(() => new Map(blobs.map((b) => [b.id, b.thumb || b.data])), [blobs]);
  const groups = useMemo(() => models
    .filter((m) => !m.deletedAt && m.photoBlobIds.length)
    .sort((a, b) => Number(!!b.online) - Number(!!a.online) || a.name.localeCompare(b.name, 'fr'))
    .map((m) => ({ id: m.id, name: m.name, photos: m.photoBlobIds.filter((id) => thumbs.get(id)) }))
    .filter((g) => g.photos.length), [models, thumbs]);
  const done = (ids: string[]) => { onPick(ids); setSel([]); onOpenChange(false); };
  const upload = async (list: FileList | null) => {
    const files = [...(list ?? [])].filter(isImageFile);
    if (!files.length) return;
    setBusy(true);
    const ids: string[] = [];
    for (const f of multiple ? files : files.slice(0, 1)) {
      try { ids.push(await savePhoto(db(), f, f.name)); } catch { toast.error(`Photo illisible : ${f.name}`); }
    }
    setBusy(false);
    if (ids.length) done(ids);
  };
  const toggle = (id: string) => (multiple ? setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])) : done([id]));
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setSel([]); onOpenChange(o); }}>
      <DialogContent title={multiple ? 'Choisir des photos' : 'Choisir une photo'} description="Parmi les photos de vos modèles, ou une nouvelle." wide>
        <div className="space-y-4 p-4 sm:p-6" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); void upload(e.dataTransfer.files); } }}>
          <input ref={input} type="file" accept="image/*" multiple={multiple} className="hidden" onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
          <Button variant="outline" className="w-full sm:w-auto" disabled={busy} onClick={() => input.current?.click()}>{busy ? <Loader2 className="animate-spin" /> : <Upload />} {multiple ? 'Importer des photos' : 'Importer une photo'}</Button>
          <p className="hidden text-[12.5px] text-muted-foreground pointer-fine:block">…ou glissez-les ici depuis votre ordinateur.</p>
          {groups.length === 0 && <p className="text-[13px] text-muted-foreground">Aucune photo de modèle sur cet appareil.</p>}
          {groups.map((g) => (
            <section key={g.id} className="space-y-1.5">
              <h4 className="text-[13px] font-medium">{g.name}</h4>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {g.photos.map((id) => (
                  <button key={id} type="button" onClick={() => toggle(id)} aria-pressed={sel.includes(id)}
                    className={cn('relative aspect-square overflow-hidden border bg-muted', sel.includes(id) && 'ring-2 ring-primary ring-offset-1')}>
                    <img src={thumbs.get(id)} alt="" className="size-full object-cover" />
                    {sel.includes(id) && <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-semibold text-white">{sel.indexOf(id) + 1}</span>}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
        {multiple && (
          <div data-slot="dialog-footer" className="sticky bottom-0 flex justify-end gap-2 border-t bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <Button disabled={!sel.length} onClick={() => done(sel)}>Ajouter {sel.length ? `(${sel.length})` : ''}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Une image (logo, photo d'accueil…). `background` : fond d'affichage pour un logo transparent. */
export function ImageField({ label, value, onChange, background, hint }: { label: string; value?: SiteImage; onChange: (img: SiteImage | undefined) => void; background?: ImageBackground; hint?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pick = async (ids: string[]) => {
    if (!ids[0]) return;
    setBusy(true);
    try { onChange({ ...(await publicUrlOfBlob(db(), ids[0], background)), ...(value?.alt ? { alt: value.alt } : {}) }); } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  };
  const drop = useFileDrop((ids) => void pick(ids), { multiple: false, disabled: busy });
  const remove = () => {
    const before = value;
    onChange(undefined);
    toast('Image retirée.', { duration: 7000, action: { label: 'Annuler', onClick: () => onChange(before) } });
  };
  return (
    <div className="flex flex-col gap-1.5" {...drop.props}>
      <span className="text-[13px] font-medium text-foreground/90">{label}</span>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => setOpen(true)} disabled={busy}
          aria-label={value ? `Changer : ${label}` : `Choisir : ${label}`}
          className={cn('grid size-20 shrink-0 place-items-center overflow-hidden border border-dashed text-muted-foreground hover:border-foreground/40', background === '#000000' ? 'bg-black' : 'bg-muted', drop.dropping && 'border-2 border-primary bg-lav-50')}>
          {busy ? <Loader2 className="size-5 animate-spin" /> : value ? <img src={value.url} alt="" className="size-full object-contain" /> : <ImagePlus className="size-5" />}
        </button>
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setOpen(true)}>{value ? 'Changer' : 'Choisir'}</Button>
          {value && <Button type="button" size="sm" variant="ghost" onClick={remove} aria-label={`Retirer : ${label}`}><Trash2 /></Button>}
        </div>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <PickerDialog open={open} onOpenChange={setOpen} onPick={(ids) => void pick(ids)} />
    </div>
  );
}

/** Plusieurs images, dans l'ordre (photos du héros, de la page À propos). */
export function ImagesField({ label, value, onChange, max = 6, hint }: { label: string; value: SiteImage[]; onChange: (imgs: SiteImage[]) => void; max?: number; hint?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<{ done: number; total: number }>();
  const add = async (ids: string[]) => {
    const take = ids.slice(0, Math.max(0, max - value.length));
    if (ids.length > take.length) toast.info(`${max} photos au plus.`);
    const out: SiteImage[] = [];
    setBusy({ done: 0, total: take.length });
    for (const id of take) {
      try { out.push(await publicUrlOfBlob(db(), id)); } catch (e) { toast.error((e as Error).message); }
      setBusy({ done: out.length, total: take.length });
    }
    setBusy(undefined);
    if (out.length) onChange([...value, ...out]);
  };
  const latest = useLatest(value);
  const [dragFrom, setDragFrom] = useState<number>();
  const drop = useFileDrop((ids) => void add(ids), { disabled: !!busy || value.length >= max });
  const moveTo = (i: number, j: number) => {
    if (j < 0 || j >= value.length || i === j) return;
    const next = [...value];
    const [x] = next.splice(i, 1);
    next.splice(j, 0, x!);
    onChange(next);
  };
  const remove = (i: number) => {
    const img = value[i]!;
    onChange(value.filter((_, k) => k !== i));
    toast('Photo retirée.', { duration: 7000, action: { label: 'Annuler', onClick: () => { const cur = [...latest.current]; cur.splice(Math.min(i, cur.length), 0, img); onChange(cur); } } });
  };
  return (
    <div className="flex flex-col gap-1.5" {...drop.props}>
      <span className="text-[13px] font-medium text-foreground/90">{label}</span>
      <div className={cn('grid grid-cols-3 gap-1.5 outline-offset-4 @[28rem]:grid-cols-4 @[40rem]:grid-cols-6', drop.dropping && 'outline-2 outline-dashed outline-primary')}>
        {value.map((img, i) => (
          <div key={`${img.url}-${i}`}
            // Ordinateur : glisser une photo sur une autre pour la ranger
            draggable={value.length > 1}
            onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', img.url); }}
            onDragEnd={() => setDragFrom(undefined)}
            onDragOver={(e) => { if (dragFrom !== undefined) { e.preventDefault(); e.stopPropagation(); } }}
            onDrop={(e) => { if (dragFrom === undefined) return; e.preventDefault(); e.stopPropagation(); moveTo(dragFrom, i); setDragFrom(undefined); }}
            className={cn('group relative aspect-square overflow-hidden border bg-muted', value.length > 1 && 'cursor-grab active:cursor-grabbing', dragFrom === i && 'opacity-40', dragFrom !== undefined && dragFrom !== i && 'hover:ring-2 hover:ring-primary')}>
            <img src={img.url} alt="" draggable={false} className="pointer-events-none size-full object-cover" />
            {i === 0 && value.length > 1 && <span className="absolute left-1 top-1 bg-white/90 px-1.5 py-0.5 text-[10.5px] font-medium text-lav-800">Principale</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/45 text-white">
              <button type="button" className="grid size-9 place-items-center disabled:opacity-30" disabled={i === 0} onClick={() => moveTo(i, i - 1)} aria-label="Ranger avant" title="Ranger avant">‹</button>
              <button type="button" className="grid size-9 place-items-center" onClick={() => remove(i)} aria-label="Retirer" title="Retirer"><Trash2 className="size-4" /></button>
              <button type="button" className="grid size-9 place-items-center disabled:opacity-30" disabled={i === value.length - 1} onClick={() => moveTo(i, i + 1)} aria-label="Ranger après" title="Ranger après">›</button>
            </div>
          </div>
        ))}
        {value.length < max && (
          <button type="button" disabled={!!busy} onClick={() => setOpen(true)} className="grid aspect-square place-items-center border border-dashed text-[12px] text-muted-foreground hover:border-foreground/40">
            {busy ? <span className="flex flex-col items-center gap-1"><Loader2 className="size-5 animate-spin" />{busy.done}/{busy.total}</span> : <span className="flex flex-col items-center gap-1"><ImagePlus className="size-5" />Ajouter</span>}
          </button>
        )}
      </div>
      {(hint || value.length > 1) && <p className="text-xs text-muted-foreground">{hint}{value.length > 1 && <span className="pointer-coarse:hidden"> Glissez une photo pour la ranger, ou déposez-en depuis l’ordinateur.</span>}</p>}
      <PickerDialog open={open} onOpenChange={setOpen} onPick={(ids) => void add(ids)} multiple />
    </div>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, ChevronLeft, ChevronRight, ImagePlus, Images, Loader2, Plus, Share2, Star, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { savePhoto } from '@/lib/blobs';
import { sharePhotos } from '@/lib/photo-share';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent } from './ui/overlay';
import { Button } from './ui/button';

type Props = {
  ids: string[]; onChange: (ids: string[]) => void; max?: number; label?: string; className?: string;
  /**
   * Galerie d'un bijou (modèle, pièce) : grande photo principale + grille, boutons « Prendre en photo » /
   * « Photothèque » au pouce, déplacement dans l'agrandissement. Sans : petites tuiles (justificatif, pièce d'identité…).
   */
  ordered?: boolean;
  /** Nom des fichiers partagés (« Bague Lune » → bague-lune-1.jpg) ; absent = pas de partage. */
  shareName?: string;
  /** Galerie vide : deux boutons sur une ligne au lieu de la grande zone (ex. pièce qui reprend déjà la photo du modèle). */
  compactEmpty?: boolean;
};

/**
 * Photos prises au téléphone ou choisies dans la photothèque (plusieurs d'un coup), optimisées sur l'appareil
 * (1500 px, WebP : src/lib/blobs.ts) et gardées dans la base locale (table `blobs`).
 */
export function PhotoPicker({ ids, onChange, max = 6, label = 'Photo', className, ordered, shareName, compactEmpty }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const blobs = useTable('blobs');
  const [busy, setBusy] = useState<{ done: number; total: number }>();
  const [open, setOpen] = useState<number>();
  const byId = new Map(blobs.map((b) => [b.id, b]));
  const left = max - ids.length;
  // Dernière liste connue : « Annuler » remet la photo à sa place même si la liste a bougé entre-temps.
  const latest = useRef(ids);
  useEffect(() => { latest.current = ids; }, [ids]);
  const [dropping, setDropping] = useState(false);
  const [dragFrom, setDragFrom] = useState<number>();

  /** Retirer, avec « Annuler » (docs/13_ERGONOMIE.md §1). La photo reste dans la base jusqu'au ménage. */
  const remove = (id: string) => {
    const at = latest.current.indexOf(id);
    if (at < 0) return;
    onChange(latest.current.filter((x) => x !== id));
    toast('Photo retirée.', {
      duration: 7000,
      action: { label: 'Annuler', onClick: () => { const cur = latest.current.filter((x) => x !== id); cur.splice(Math.min(at, cur.length), 0, id); onChange(cur); } },
    });
  };
  /** Fichiers glissés depuis le Finder ou le bureau. */
  const dropProps = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes('Files') && left > 0) { e.preventDefault(); setDropping(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); },
    onDrop: (e: React.DragEvent) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setDropping(false); void add(e.dataTransfer.files); },
  };

  const add = async (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
    if (!files.length) return;
    const take = files.slice(0, Math.max(0, left));
    if (files.length > take.length) toast.info(`${max} photos au plus : ${files.length - take.length} non ajoutée${files.length - take.length > 1 ? 's' : ''}.`);
    setBusy({ done: 0, total: take.length });
    const added: string[] = [];
    try {
      // Une à une : un iPhone garde la mémoire pour la suivante (photos de 12 à 48 Mpx)
      for (const f of take) {
        try { added.push(await savePhoto(db(), f, f.name)); } catch { toast.error(`Photo illisible : ${f.name}`); }
        setBusy({ done: added.length, total: take.length });
      }
    } finally {
      if (added.length) onChange([...ids, ...added]);
      setBusy(undefined);
    }
  };

  const move = (i: number, to: number) => {
    if (to < 0 || to >= ids.length) return;
    const next = [...ids];
    const [x] = next.splice(i, 1);
    next.splice(to, 0, x!);
    onChange(next);
    if (open !== undefined) setOpen(to);
  };

  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files; void add(f).finally(() => { e.target.value = ''; }); }} />
      <input ref={library} type="file" accept="image/*" multiple={left > 1} className="hidden" onChange={(e) => { const f = e.target.files; void add(f).finally(() => { e.target.value = ''; }); }} />
    </>
  );

  const viewer = (
    <Dialog open={open !== undefined} onOpenChange={(o) => !o && setOpen(undefined)}>
      {open !== undefined && ids[open] && (
        <Viewer ids={ids} index={open} ordered={ordered} shareName={shareName} byId={byId}
          onIndex={setOpen} onMove={move} onRemove={() => { const id = ids[open]!; setOpen(undefined); remove(id); }} />
      )}
    </Dialog>
  );

  if (!ordered) return <Tiles {...{ ids, label, className, left, busy, byId, inputs, viewer, camera, library, shareName, remove, dropProps, dropping }} openAt={setOpen} />;

  const pending = busy ? busy.total - busy.done : 0;
  return (
    <div className={cn('relative space-y-2.5', className)} {...dropProps}>
      {dropping && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center border-2 border-dashed border-primary bg-lav-50/90 text-[14px] font-medium text-lav-800">
          <span className="flex items-center gap-2"><ImagePlus className="size-5" /> Déposez les photos ici</span>
        </div>
      )}
      {ids.length === 0 && !busy && compactEmpty ? (
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="hidden h-11 flex-1 pointer-coarse:flex" onClick={() => camera.current?.click()}><Camera /> Photographier</Button>
          <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => library.current?.click()}><Images /> Photothèque</Button>
        </div>
      ) : ids.length === 0 && !busy ? (
        // Rien encore : une grande zone à toucher (appareil photo sur téléphone, fichiers sur ordinateur)
        <button type="button" onClick={() => (matchMedia('(pointer: coarse)').matches ? camera : library).current?.click()}
          className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 border border-dashed border-lav-200 bg-lav-50/50 px-6 text-center transition-colors hover:bg-lav-50 sm:aspect-[16/7]">
          <span className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-btn"><Camera className="size-6" /></span>
          <span className="text-[15px] font-medium">Photographier le bijou</span>
          <span className="max-w-xs text-[12.5px] leading-snug text-muted-foreground">Plusieurs angles si vous voulez : la première photo sert partout, les autres partent avec la boutique en ligne.<span className="pointer-coarse:hidden"> Vous pouvez aussi glisser les photos ici.</span></span>
        </button>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 @[34rem]:grid-cols-5">
          {ids.map((id, i) => {
            const b = byId.get(id);
            return (
              <button key={id} type="button" onClick={() => setOpen(i)} aria-label={i === 0 ? 'Photo principale : agrandir' : `Photo ${i + 1} : agrandir`}
                // Ordinateur : glisser une photo sur une autre pour la ranger (au téléphone : dans l'agrandissement)
                draggable={ids.length > 1}
                onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); }}
                onDragEnd={() => setDragFrom(undefined)}
                onDragOver={(e) => { if (dragFrom !== undefined) { e.preventDefault(); e.stopPropagation(); } }}
                onDrop={(e) => { if (dragFrom === undefined) return; e.preventDefault(); e.stopPropagation(); move(dragFrom, i); setDragFrom(undefined); }}
                className={cn('group relative aspect-square cursor-pointer overflow-hidden bg-muted outline-offset-2', i === 0 && 'col-span-2 row-span-2', dragFrom === i && 'opacity-40', dragFrom !== undefined && dragFrom !== i && 'ring-1 ring-lav-200 hover:ring-2 hover:ring-primary')}>
                {(b?.data || b?.thumb) && <img src={i === 0 ? b.data || b.thumb : (b.thumb || b.data)} alt="" draggable={false} className="pointer-events-none size-full object-cover transition-transform duration-300 group-active:scale-[0.97]" />}
                {i === 0
                  ? <span className="absolute top-2 left-2 inline-flex items-center gap-1 bg-white/90 px-1.5 py-0.5 text-[11px] font-medium text-lav-800 shadow-sm backdrop-blur"><Star className="size-3 fill-current" /> Principale</span>
                  : <span className="absolute right-1 bottom-1 grid size-5 place-items-center rounded-full bg-black/45 text-[10.5px] font-medium text-white">{i + 1}</span>}
              </button>
            );
          })}
          {Array.from({ length: pending }, (_, i) => (
            <div key={`p${i}`} className={cn('grid aspect-square animate-pulse place-items-center bg-lav-50 text-lav-600', ids.length === 0 && i === 0 && 'col-span-2 row-span-2')}>
              <Loader2 className="size-5 animate-spin" />
            </div>
          ))}
          {/* case suivante : une photo de plus, sans chercher le bouton */}
          {left > 0 && !busy && (
            <button type="button" aria-label="Ajouter une photo" onClick={() => (matchMedia('(pointer: coarse)').matches ? camera : library).current?.click()}
              className="grid aspect-square place-items-center border border-dashed border-lav-200 bg-lav-50/40 text-lav-600 transition-colors hover:bg-lav-50 active:bg-lav-50">
              <Plus className="size-6" />
            </button>
          )}
        </div>
      )}

      {(ids.length > 0 || busy) && (
        <div className="flex items-center gap-2">
          {left > 0 && (
            <>
              <Button type="button" className="hidden h-11 min-w-0 flex-1 px-3 pointer-coarse:flex" disabled={!!busy} onClick={() => camera.current?.click()}>
                <Camera /> {ids.length ? 'Encore une' : 'Appareil'}
              </Button>
              {/* téléphone : l'appareil photo prend la place, la photothèque tient dans une icône */}
              <Button type="button" variant="outline" className="h-11 min-w-0 flex-1 px-3 pointer-coarse:w-11 pointer-coarse:flex-none pointer-coarse:px-0" disabled={!!busy} onClick={() => library.current?.click()}
                aria-label="Ajouter depuis la photothèque" title="Photothèque">
                <Images /> <span className="pointer-coarse:hidden">Ajouter des photos</span>
              </Button>
            </>
          )}
          {shareName && ids.length > 0 && (
            <Button type="button" variant="outline" size="icon" className="size-11 shrink-0" aria-label="Partager les photos (Enregistrer dans Photos, envoyer, télécharger)" title="Partager les photos"
              onClick={() => void sharePhotos(db(), ids, shareName)}>
              <Share2 />
            </Button>
          )}
        </div>
      )}
      <p className="text-[12px] leading-snug text-muted-foreground" aria-live="polite">
        {busy
          ? `Optimisation des photos… ${busy.done} / ${busy.total}`
          : ids.length ? <>{ids.length} / {max} photo{ids.length > 1 ? 's' : ''} · <span className="pointer-coarse:hidden">glissez une photo pour la ranger, cliquez pour l’agrandir.</span><span className="hidden pointer-coarse:inline">touchez une photo pour la ranger ou en faire la principale.</span></> : null}
      </p>
      {inputs}
      {viewer}
    </div>
  );
}

/** Petites tuiles : un justificatif, une pièce d'identité, les objets d'un achat. */
function Tiles({ ids, label, className, left, busy, byId, inputs, viewer, camera, library, shareName, openAt, remove, dropProps, dropping }: {
  ids: string[]; remove: (id: string) => void; dropProps: Record<string, (e: React.DragEvent) => void>; dropping: boolean; label: string; className?: string; left: number; busy?: { done: number; total: number };
  byId: Map<string, { data: string; thumb?: string }>; inputs: React.ReactNode; viewer: React.ReactNode;
  camera: React.RefObject<HTMLInputElement | null>; library: React.RefObject<HTMLInputElement | null>; shareName?: string; openAt: (i: number) => void;
}) {
  const tile = 'grid size-20 place-items-center border border-dashed text-[11.5px] text-muted-foreground hover:bg-muted pointer-coarse:size-[88px]';
  return (
    <div className={cn('flex flex-wrap gap-2 outline-offset-4', dropping && 'outline-2 outline-dashed outline-primary', className)} {...dropProps}>
      {ids.map((id, i) => {
        const b = byId.get(id);
        return (
          <div key={id} className="relative size-20 border bg-muted pointer-coarse:size-[88px]">
            <button type="button" className="block size-full" onClick={() => openAt(i)} aria-label={`Agrandir la photo ${i + 1}`}>
              {(b?.thumb || b?.data) && <img src={b.thumb || b.data} alt="" className="size-full object-cover" />}
            </button>
            <button type="button" aria-label="Retirer la photo" onClick={() => remove(id)} className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border bg-white shadow pointer-coarse:size-7"><X className="size-3.5" /></button>
          </div>
        );
      })}
      {left > 0 && (busy ? (
        <div className={cn(tile, 'border-solid')}>
          <span className="flex flex-col items-center gap-1"><Loader2 className="size-5 animate-spin" />{busy.total > 1 ? `${busy.done}/${busy.total}` : ''}</span>
        </div>
      ) : (
        <>
          <button type="button" onClick={() => camera.current?.click()} className={cn(tile, 'hidden pointer-coarse:grid')}>
            <span className="flex flex-col items-center gap-1"><Camera className="size-5" />{ids.length ? 'Encore une' : label}</span>
          </button>
          <button type="button" onClick={() => library.current?.click()} className={tile}>
            <span className="flex flex-col items-center gap-1 text-center leading-tight">
              <ImagePlus className="size-5" />
              <span className="pointer-coarse:hidden">{ids.length ? 'Ajouter' : label}</span>
              <span className="hidden pointer-coarse:inline">Photothèque</span>
            </span>
          </button>
        </>
      ))}
      {shareName && ids.length > 0 && (
        <button type="button" onClick={() => void sharePhotos(db(), ids, shareName)} className={cn(tile, 'border-solid')}>
          <span className="flex flex-col items-center gap-1"><Share2 className="size-5" />Partager</span>
        </button>
      )}
      {inputs}
      {viewer}
    </div>
  );
}

/** Agrandissement : glisser (ou flèches) pour passer d'une photo à l'autre ; ranger, mettre en principale, partager, retirer. */
function Viewer({ ids, index, ordered, shareName, byId, onIndex, onMove, onRemove }: {
  ids: string[]; index: number; ordered?: boolean; shareName?: string; byId: Map<string, { data: string }>;
  onIndex: (i: number) => void; onMove: (from: number, to: number) => void; onRemove: () => void;
}) {
  const start = useRef<number | null>(null);
  const cur = byId.get(ids[index]!);
  const go = (d: number) => onIndex(Math.min(ids.length - 1, Math.max(0, index + d)));
  return (
    <DialogContent title={ordered && index === 0 ? 'Photo principale' : `Photo ${index + 1} sur ${ids.length}`} wide>
      <div className="relative -mx-[var(--dlg-px)] -mt-4 bg-black/[0.03] sm:mx-0 sm:mt-0"
        onPointerDown={(e) => { start.current = e.clientX; }}
        onPointerUp={(e) => { if (start.current !== null && Math.abs(e.clientX - start.current) > 50) go(e.clientX < start.current ? 1 : -1); start.current = null; }}>
        {cur && <img src={cur.data} alt="" draggable={false} className="mx-auto max-h-[58dvh] w-auto max-w-full touch-pan-y select-none object-contain" />}
        {ids.length > 1 && (
          <>
            <button type="button" aria-label="Photo précédente" disabled={index === 0} onClick={() => go(-1)} className="absolute top-1/2 left-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 shadow disabled:opacity-0"><ChevronLeft className="size-5" /></button>
            <button type="button" aria-label="Photo suivante" disabled={index === ids.length - 1} onClick={() => go(1)} className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/85 shadow disabled:opacity-0"><ChevronRight className="size-5" /></button>
            <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
              {ids.map((id, i) => <span key={id} className={cn('size-1.5 rounded-full bg-black/25', i === index && 'w-4 bg-lav-600')} />)}
            </div>
          </>
        )}
      </div>
      <div data-slot="dialog-footer" className="flex flex-wrap items-center gap-2">
        {ids.length > 1 && (
          <div className="flex items-center gap-1">
            <span className="mr-1 text-[12.5px] text-muted-foreground">Ranger</span>
            <Button variant="outline" size="icon" aria-label="Ranger avant" disabled={index === 0} onClick={() => onMove(index, index - 1)}><ArrowLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Ranger après" disabled={index === ids.length - 1} onClick={() => onMove(index, index + 1)}><ArrowRight /></Button>
          </div>
        )}
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {ordered && index > 0 && <Button variant="outline" onClick={() => onMove(index, 0)}><Star /> Principale</Button>}
          {shareName && <Button variant="outline" size="icon" aria-label="Partager" onClick={() => void sharePhotos(db(), [ids[index]!], shareName)}><Share2 /></Button>}
          <Button variant="outline" onClick={onRemove}><Trash2 /> Retirer</Button>
        </div>
      </div>
    </DialogContent>
  );
}

/** Affiche une photo de la table `blobs`. */
export function BlobImage({ id, thumb, className, alt = '' }: { id?: string; thumb?: boolean; className?: string; alt?: string }) {
  const blobs = useTable('blobs');
  const b = id ? blobs.find((x) => x.id === id) : undefined;
  if (!b || !(b.data || b.thumb)) return null; // photo pas encore reçue (synchro en cours)
  return <img src={thumb ? b.thumb || b.data : b.data || b.thumb} alt={alt} className={className} />;
}

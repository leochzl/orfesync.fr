'use client';
import { useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { db } from '@/lib/data';
import { useTable } from '@/lib/hooks';
import { savePhoto } from '@/lib/blobs';
import { cn } from '@/lib/utils';

/** Photos (caméra du téléphone ou fichier), redimensionnées et gardées dans la base locale (table `blobs`). */
export function PhotoPicker({ ids, onChange, max = 6, label = 'Photo', className }: { ids: string[]; onChange: (ids: string[]) => void; max?: number; label?: string; className?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const blobs = useTable('blobs');
  const [busy, setBusy] = useState(false);
  const byId = new Map(blobs.map((b) => [b.id, b]));
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {ids.map((id) => {
        const b = byId.get(id);
        return (
          <div key={id} className="relative size-20 border bg-muted">
            {b && <img src={b.thumb ?? b.data} alt="" className="size-full object-cover" />}
            <button type="button" aria-label="Retirer la photo" onClick={() => onChange(ids.filter((x) => x !== id))} className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full border bg-white shadow"><X className="size-3.5" /></button>
          </div>
        );
      })}
      {ids.length < max && (
        <button type="button" onClick={() => input.current?.click()} className="grid size-20 place-items-center border border-dashed text-[11.5px] text-muted-foreground hover:bg-muted">
          {busy ? <Loader2 className="size-5 animate-spin" /> : <span className="flex flex-col items-center gap-1"><Camera className="size-5" />{label}</span>}
        </button>
      )}
      <input ref={input} type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        setBusy(true);
        try { onChange([...ids, await savePhoto(db(), f, f.name)]); } finally { setBusy(false); }
      }} />
    </div>
  );
}

/** Affiche une photo de la table `blobs`. */
export function BlobImage({ id, thumb, className, alt = '' }: { id?: string; thumb?: boolean; className?: string; alt?: string }) {
  const blobs = useTable('blobs');
  const b = id ? blobs.find((x) => x.id === id) : undefined;
  if (!b) return null;
  return <img src={thumb ? (b.thumb ?? b.data) : b.data} alt={alt} className={className} />;
}

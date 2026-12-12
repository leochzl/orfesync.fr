'use client';
import { useEffect, useState } from 'react';
import { Check, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Piece } from '@orfesync/db-local';
import { BlobImage } from '@/components/photo-picker';
import { cn } from '@/lib/utils';
import { RefInput } from './ref-input';

/** Liste des scans d'un inventaire de retour, gardée sur l'appareil jusqu'à validation (rechargement, veille). */
export function useScanList(key: string) {
  const storageKey = `ofs-scan-${key}`;
  const [scanned, setScanned] = useState<string[]>([]);
  useEffect(() => {
    try {
      setScanned(JSON.parse(localStorage.getItem(storageKey) ?? '[]') as string[]);
    } catch {
      setScanned([]);
    }
  }, [storageKey]);
  const save = (next: string[]) => {
    setScanned(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  };
  return {
    scanned,
    add: (refs: string[]) => save([...scanned, ...refs.filter((r) => !scanned.some((s) => s.toUpperCase() === r.toUpperCase()))]),
    remove: (ref: string) => save(scanned.filter((s) => s.toUpperCase() !== ref.toUpperCase())),
    clear: () => {
      setScanned([]);
      try { localStorage.removeItem(storageKey); } catch {}
    },
  };
}

function vibrate() {
  try { navigator.vibrate?.(30); } catch {}
}

/** Pièces attendues, cochées au fil des scans (ou d'un toucher). */
export function ScanChecklist({ expected, scanned, onAdd, onRemove }: { expected: { pieceId: string; ref: string; piece?: Piece }[]; scanned: string[]; onAdd: (refs: string[]) => void; onRemove: (ref: string) => void }) {
  const seen = new Set(scanned.map((s) => s.toUpperCase()));
  const isSeen = (e: { pieceId: string; ref: string }) => seen.has(e.ref.toUpperCase()) || seen.has(e.pieceId.toUpperCase());
  const count = expected.filter(isSeen).length;
  return (
    <div className="space-y-3">
      <RefInput autoFocus onRefs={(r) => { vibrate(); onAdd(r); }} placeholder="Scannez ou saisissez une référence" />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-[13px] text-muted-foreground"><strong className="font-mono text-foreground">{count}</strong> / {expected.length} revenue{count > 1 ? 's' : ''} · touchez une ligne pour la cocher à la main.</p>
        {count < expected.length && (
          <Button size="sm" variant="outline" onClick={() => onAdd(expected.filter((e) => !isSeen(e)).map((e) => e.ref))}>
            <CheckCheck /> Tout est revenu
          </Button>
        )}
      </div>
      <div className="divide-y border">
        {expected.map((e) => {
          const ok = isSeen(e);
          return (
            <button key={e.pieceId} type="button" onClick={() => (ok ? onRemove(scanned.find((s) => s.toUpperCase() === e.ref.toUpperCase() || s.toUpperCase() === e.pieceId.toUpperCase()) ?? e.ref) : onAdd([e.ref]))}
              className={cn('flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted/60 pointer-coarse:min-h-14', ok && 'bg-success-soft/60')}>
              <span className={cn('grid size-6 shrink-0 place-items-center border', ok ? 'border-success bg-success text-white' : 'border-foreground/20')}>{ok && <Check className="size-4" />}</span>
              <BlobImage id={e.piece?.photoBlobIds[0]} thumb className="size-9 shrink-0 border object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{e.piece?.label ?? e.ref}</span>
                <span className="font-mono text-[12px] text-muted-foreground">{e.ref}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

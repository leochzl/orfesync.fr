'use client';
import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import type { Piece } from '@orfesync/db-local';
import { pieceStatus } from '@orfesync/stock';
import { useTable } from '@/lib/hooks';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Checkbox, Input } from '@/components/ui/input';
import { MetalBadge } from '@/components/metal';
import { BlobImage } from '@/components/photo-picker';
import { money } from '@/lib/utils';
import { RefInput } from './ref-input';

/** Pièces disponibles à l'atelier (statut calculé depuis le journal), hors réservées. */
const NONE: string[] = [];
export function useAvailablePieces(exclude: string[] = NONE): Piece[] {
  const pieces = useTable('pieces');
  const movements = useTable('movements');
  const locations = useTable('locations');
  return useMemo(() => {
    const ex = new Set(exclude);
    const live = movements.filter((m) => !m.deletedAt);
    return pieces.filter((p) => !p.deletedAt && !p.reservedFor && !ex.has(p.id) && pieceStatus(live, p.id, locations) === 'workshop').sort((a, b) => a.ref.localeCompare(b.ref));
  }, [pieces, movements, locations, exclude]);
}

/** Choix de pièces disponibles : recherche, cases à cocher, saisie / scan de références. */
export function PiecePicker({ open, onOpenChange, exclude, onPick, title = 'Ajouter des pièces' }: { open: boolean; onOpenChange: (v: boolean) => void; exclude: string[]; onPick: (ids: string[]) => void | Promise<void>; title?: string }) {
  const available = useAvailablePieces(exclude);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? available.filter((p) => p.ref.toLowerCase().includes(s) || p.label.toLowerCase().includes(s)) : available;
  }, [available, q]);
  const toggle = (id: string) => setSel((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const byRef = (refs: string[]) => {
    const n = new Set(sel);
    const unknown: string[] = [];
    for (const r of refs) {
      const p = available.find((x) => x.ref.toUpperCase() === r.toUpperCase());
      if (p) n.add(p.id);
      else unknown.push(r);
    }
    setSel(n);
    if (unknown.length) toast.warning(`Introuvable ou indisponible à l’atelier : ${unknown.join(', ')}`);
  };
  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSel(new Set()); }}>
      <DialogContent title={title} description="Seules les pièces présentes à l’atelier sont proposées." wide>
        <div className="space-y-3">
          <RefInput onRefs={byRef} />
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher (référence, désignation)" className="pl-8" />
          </div>
          <div className="max-h-[50vh] divide-y overflow-y-auto border">
            {list.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">Aucune pièce disponible à l’atelier.</p>}
            {list.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60">
                <Checkbox checked={sel.has(p.id)} onChange={() => toggle(p.id)} />
                <BlobImage id={p.photoBlobIds[0]} thumb className="size-9 shrink-0 border object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{p.label}</span>
                  <span className="font-mono text-[12px] text-muted-foreground">{p.ref}</span>
                </span>
                <MetalBadge metal={p.metal} fineness={p.fineness} />
                <span className="w-20 text-right font-mono text-[13px]">{money(p.pricePublicCents)}</span>
              </label>
            ))}
          </div>
        </div>
        <DialogFooter>
          <span className="mr-auto text-sm text-muted-foreground">{sel.size} sélectionnée{sel.size > 1 ? 's' : ''}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!sel.size} onClick={async () => { await onPick([...sel]); setSel(new Set()); onOpenChange(false); }}>Ajouter</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

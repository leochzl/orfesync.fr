'use client';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import type { Piece } from '@orfesync/db-local';
import { pieceStatus } from '@orfesync/stock';
import { useTable } from '@/lib/hooks';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/input';
import { SearchInput, matches } from '@/components/ui/search-input';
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
    // Une passe sur le journal (regroupé par pièce), pas un parcours complet par pièce (docs/13_ERGONOMIE.md §4).
    const byPiece = new Map<string, typeof movements>();
    for (const m of movements) {
      if (m.deletedAt || !m.pieceId) continue;
      (byPiece.get(m.pieceId) ?? byPiece.set(m.pieceId, []).get(m.pieceId)!).push(m);
    }
    return pieces.filter((p) => !p.deletedAt && !p.reservedFor && !ex.has(p.id) && pieceStatus(byPiece.get(p.id) ?? [], p.id, locations) === 'workshop').sort((a, b) => a.ref.localeCompare(b.ref));
  }, [pieces, movements, locations, exclude]);
}

/** Choix de pièces disponibles : recherche, cases à cocher, saisie / scan de références. */
export function PiecePicker({ open, onOpenChange, exclude, onPick, title = 'Ajouter des pièces' }: { open: boolean; onOpenChange: (v: boolean) => void; exclude: string[]; onPick: (ids: string[]) => void | Promise<void>; title?: string }) {
  const available = useAvailablePieces(exclude);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const list = useMemo(() => {
    return q.trim() ? available.filter((p) => matches(`${p.ref} ${p.label}`, q)) : available;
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
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={q} onChange={setQ} slash={false} placeholder="Rechercher (référence, désignation)…" className="min-w-48 flex-1" />
            {list.length > 1 && (
              list.every((p) => sel.has(p.id))
                ? <Button size="sm" variant="ghost" onClick={() => setSel((cur) => { const n = new Set(cur); list.forEach((p) => n.delete(p.id)); return n; })}>Tout décocher</Button>
                : <Button size="sm" variant="outline" onClick={() => setSel((cur) => new Set([...cur, ...list.map((p) => p.id)]))}>Tout cocher ({list.length})</Button>
            )}
          </div>
          <div className="max-h-[50vh] divide-y overflow-y-auto border">
            {list.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">{q.trim() && available.length ? `Aucune pièce disponible ne correspond à « ${q.trim()} ».` : 'Aucune pièce disponible à l’atelier.'}</p>}
            {list.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/60 pointer-coarse:min-h-14">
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
          <span className="mr-auto text-sm text-muted-foreground">{sel.size} sélectionnée{sel.size > 1 ? 's' : ''}{sel.size > 0 && <> · <span className="font-mono">{money(available.filter((p) => sel.has(p.id)).reduce((n, p) => n + p.pricePublicCents, 0))}</span></>}</span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button disabled={!sel.size} onClick={async () => { await onPick([...sel]); setSel(new Set()); setQ(''); onOpenChange(false); }}>Ajouter{sel.size > 1 ? ` ${sel.size} pièces` : ''}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

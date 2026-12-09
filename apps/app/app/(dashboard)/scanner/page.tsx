'use client';
import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Check, ClipboardCheck, Search, ShoppingBasket, Store, X } from 'lucide-react';
import { toast } from 'sonner';
import { inventoryDiff } from '@orfesync/stock';
import type { Piece } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useTable } from '@/lib/hooks';
import { pieceByCode, recordMissingPieces, type PieceState } from '@/lib/domain/pieces';
import { PieceStatusPill, useLocationNames, usePieceStates } from '@/features/pieces/piece-status';
import { ManualCodeInput, ScanView, scanFeedback } from '@/components/scan-view';
import { Button } from '@/components/ui/button';
import { Checkbox, NativeSelect } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { cn, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Scanner /></Suspense>;
}

type Mode = 'chercher' | 'inventaire' | 'caisse' | 'depot';
const MODES: { id: Mode; label: string; icon: typeof Search }[] = [
  { id: 'chercher', label: 'Chercher', icon: Search },
  { id: 'inventaire', label: 'Inventaire', icon: ClipboardCheck },
  { id: 'caisse', label: 'Caisse', icon: ShoppingBasket },
  { id: 'depot', label: 'Dépôt', icon: Store },
];

/** Scanner plein écran (docs/4_UI_UX.md §5.7) : `?mode=chercher|inventaire|caisse|depot` (`&emplacement=` pour l'inventaire). */
function Scanner() {
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('mode');
  const mode: Mode = MODES.some((m) => m.id === raw) ? (raw as Mode) : 'chercher';
  const pieces = useTable('pieces');
  const locations = useTable('locations');
  const states = usePieceStates();
  const locationNames = useLocationNames();
  const byId = useById('pieces');
  const [scanned, setScanned] = useState<string[]>([]);
  const [last, setLast] = useState<{ text: string; ok: boolean } | null>(null);
  const [locationId, setLocationId] = useState(params.get('emplacement') ?? 'workshop');
  const [review, setReview] = useState(false);

  const setMode = (m: Mode) => {
    setScanned([]);
    setLast(null);
    router.replace(`/scanner?mode=${m}`);
  };
  const close = () => (window.history.length > 1 ? router.back() : router.push('/pieces'));

  const expected = useMemo(
    () => (mode === 'inventaire' ? pieces.filter((p) => { const s = states.get(p.id); return s?.inStock && s.locationId === locationId; }).map((p) => p.id) : []),
    [mode, pieces, states, locationId],
  );
  const diff = useMemo(() => inventoryDiff(expected, scanned), [expected, scanned]);

  const onCode = (text: string) => {
    const piece = pieceByCode(db(), text);
    if (!piece) {
      scanFeedback(false);
      setLast({ text: `Code inconnu : ${text.slice(0, 40)}`, ok: false });
      return;
    }
    if (mode === 'chercher') {
      scanFeedback(true);
      router.push(`/pieces/fiche?id=${piece.id}`);
      return;
    }
    const s = states.get(piece.id);
    if ((mode === 'caisse' || mode === 'depot') && !s?.inStock) {
      scanFeedback(false);
      setLast({ text: `${piece.ref} : ${s?.status === 'sold' ? 'déjà vendue' : 'hors stock'}`, ok: false });
      return;
    }
    scanFeedback(true);
    setLast({ text: piece.ref, ok: true });
    setScanned((cur) => (cur.includes(piece.id) ? cur : [piece.id, ...cur]));
  };

  const continueTo = () => {
    const ids = [...scanned].reverse().join(',');
    if (mode === 'caisse') router.push(`/salons/caisse?pieces=${ids}${params.get('id') ? `&id=${params.get('id')}` : ''}`);
    else router.push(`/confies/depot?nouveau=1&pieces=${ids}`);
  };

  const locationOptions = locations.filter((l) => !l.deletedAt && l.active && l.id !== 'outside');
  const scannedPieces = scanned.map((id) => byId.get(id)).filter((p): p is Piece => !!p);
  const total = scannedPieces.reduce((s, p) => s + p.pricePublicCents, 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-2 px-3 py-2 text-white">
        <button type="button" onClick={close} aria-label="Fermer le scanner" className="grid size-11 place-items-center rounded-full bg-white/10"><X className="size-5" /></button>
        <div className="flex flex-1 justify-center gap-1 overflow-x-auto">
          {MODES.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setMode(id)} className={cn('inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-[13px]', mode === id ? 'bg-white text-black' : 'bg-white/10 text-white')}>
              <Icon className="size-4" />{label}
            </button>
          ))}
        </div>
      </div>

      <ScanView onCode={onCode} feedback={false} paused={review} className="min-h-0 flex-1">
        {last && (
          <div className={cn('absolute inset-x-3 top-3 z-10 mx-auto max-w-sm px-3 py-2 text-center text-[14px] font-medium shadow', last.ok ? 'bg-success text-white' : 'bg-danger text-white')}>
            {last.ok ? `✓ ${last.text}` : last.text}
          </div>
        )}
      </ScanView>

      <div className="max-h-[48dvh] space-y-3 overflow-y-auto bg-surface px-3 pb-3 pt-3">
        {mode === 'inventaire' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">Emplacement</span>
            <NativeSelect value={locationId} onChange={(e) => { setLocationId(e.target.value); setScanned([]); }} className="min-w-44 flex-1">
              {!locationOptions.some((l) => l.id === 'workshop') && <option value="workshop">Atelier</option>}
              {locationOptions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </NativeSelect>
            <span className="font-mono text-[14px]">{diff.found.length}/{expected.length}</span>
          </div>
        )}
        <ManualCodeInput onSubmit={onCode} />
        {mode === 'chercher' && <p className="text-[13px] text-muted-foreground">Visez l’étiquette d’une pièce : sa fiche s’ouvre.</p>}

        {mode !== 'chercher' && (
          <>
            <ul className="divide-y border">
              {scannedPieces.map((p) => (
                <ScannedRow
                  key={p.id}
                  piece={p}
                  state={states.get(p.id)}
                  extra={mode === 'inventaire' && !expected.includes(p.id) ? `Inattendue ici${states.get(p.id)?.locationId ? ` (attendue : ${locationNames.get(states.get(p.id)!.locationId!) ?? '?'})` : ''}` : undefined}
                  onRemove={() => setScanned((cur) => cur.filter((x) => x !== p.id))}
                />
              ))}
              {!scannedPieces.length && <li className="px-3 py-3 text-[13px] text-muted-foreground">Aucune pièce scannée.</li>}
            </ul>
            <div className="flex items-center gap-2">
              {mode === 'inventaire' ? (
                <Button className="flex-1" onClick={() => setReview(true)}><ClipboardCheck /> Terminer l’inventaire</Button>
              ) : (
                <>
                  <span className="text-[13px] text-muted-foreground">{scannedPieces.length} pièce{scannedPieces.length > 1 ? 's' : ''} · <span className="font-mono">{money(total)}</span></span>
                  <Button className="ml-auto" disabled={!scannedPieces.length} onClick={continueTo}>
                    {mode === 'caisse' ? 'Encaisser' : 'Préparer le dépôt'} <ArrowRight />
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {mode === 'inventaire' && (
        <InventoryReview
          open={review}
          onOpenChange={setReview}
          locationId={locationId}
          locationName={locationNames.get(locationId) ?? 'Atelier'}
          diff={diff}
          byId={byId}
          onDone={() => { setScanned([]); setReview(false); }}
        />
      )}
    </div>
  );
}

function ScannedRow({ piece, state, extra, onRemove }: { piece: Piece; state?: PieceState; extra?: string; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[13px] font-medium">{piece.ref}</p>
        <p className="truncate text-[12px] text-muted-foreground">{piece.label}</p>
        {extra && <p className="text-[12px] text-warning">{extra}</p>}
      </div>
      <span className="font-mono text-[13px]">{money(piece.pricePublicCents)}</span>
      {state && <PieceStatusPill status={state.status} className="hidden sm:inline-flex" />}
      <Button size="icon-sm" variant="ghost" aria-label={`Retirer ${piece.ref}`} onClick={onRemove}><X /></Button>
    </li>
  );
}

/** Bilan d'inventaire : retrouvées, manquantes (à enregistrer en sortie « manquante »), inattendues. */
function InventoryReview({
  open, onOpenChange, locationId, locationName, diff, byId, onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  locationId: string;
  locationName: string;
  diff: ReturnType<typeof inventoryDiff>;
  byId: Map<string, Piece>;
  onDone: () => void;
}) {
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const toRecord = diff.missing.filter((id) => !unchecked.has(id));
  const save = async () => {
    const r = await recordMissingPieces(db(), { locationId, pieceIds: toRecord });
    toast.success(r.count ? `${r.count} pièce${r.count > 1 ? 's' : ''} enregistrée${r.count > 1 ? 's' : ''} manquante${r.count > 1 ? 's' : ''}` : 'Inventaire terminé');
    onDone();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Inventaire — ${locationName}`} description={`${diff.found.length} retrouvée${diff.found.length > 1 ? 's' : ''} · ${diff.missing.length} manquante${diff.missing.length > 1 ? 's' : ''} · ${diff.unexpected.length} inattendue${diff.unexpected.length > 1 ? 's' : ''}`}>
        <div className="space-y-4 text-[14px]">
          {diff.missing.length > 0 ? (
            <div className="space-y-2">
              <p className="font-medium">Non retrouvées</p>
              <p className="text-[13px] text-muted-foreground">Les pièces cochées sortent du stock avec le statut « manquante » (mouvement d’inventaire). Si elles réapparaissent, la sortie s’annule par un contre-mouvement.</p>
              <ul className="divide-y border">
                {diff.missing.map((id) => {
                  const p = byId.get(id);
                  return (
                    <li key={id} className="px-3 py-2">
                      <Checkbox
                        checked={!unchecked.has(id)}
                        onChange={() => setUnchecked((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; })}
                        label={<span><span className="font-mono text-[13px]">{p?.ref}</span> <span className="text-muted-foreground">{p?.label}</span></span>}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-success"><Check className="size-4" /> Toutes les pièces attendues sont là.</p>
          )}
          {diff.unexpected.length > 0 && (
            <div className="space-y-1">
              <p className="font-medium">Inattendues à cet emplacement</p>
              <p className="text-[13px] text-muted-foreground">Le journal les place ailleurs : vérifiez leur fiche (un transfert n’a peut-être pas été saisi).</p>
              <ul className="divide-y border">
                {diff.unexpected.map((id) => (
                  <li key={id} className="px-3 py-2"><Link href={`/pieces/fiche?id=${id}`} className="font-mono text-[13px] hover:underline">{byId.get(id)?.ref}</Link></li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Continuer à scanner</Button>
          <Button onClick={save}>{toRecord.length ? `Enregistrer ${toRecord.length} manquante${toRecord.length > 1 ? 's' : ''}` : 'Terminer'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

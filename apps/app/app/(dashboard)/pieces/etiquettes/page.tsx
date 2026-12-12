'use client';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'next/navigation';
import { CheckCheck, Printer, Tags } from 'lucide-react';
import { toast } from 'sonner';
import type { Piece } from '@orfesync/db-local';
import { db } from '@/lib/data';
import { useById, useTable } from '@/lib/hooks';
import { defaultLabelQty, importedPieceIds, labelState, layoutSheets, markLabelsPrinted, needsLabel, nextStartCell, type LabelState } from '@/lib/domain/labels';
import { PieceLabel, type LabelFormat } from '@/features/pieces/piece-label';
import { useLocationNames, usePieceStates } from '@/features/pieces/piece-status';
import { BackToList } from '@/components/ui/list-tools';
import { FilterChips } from '@/components/ui/filter-chips';
import { SearchInput, matches } from '@/components/ui/search-input';
import { useUrlParam } from '@/lib/url-state';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Field, Input, NativeSelect, Switch } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/overlay';
import { StatusPill } from '@/components/metal';
import { cn, fmtDate, money } from '@/lib/utils';

export default function Page() {
  return <Suspense><Labels /></Suspense>;
}

// Planche A4 de 65 étiquettes autocollantes 38,1 × 21,2 mm (5 × 13), format courant du commerce.
const SHEET = { cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.65, gapX: 2.54, gapY: 0 };
const PER_SHEET = SHEET.cols * SHEET.rows;
const FORMAT_KEY = 'ofs-label-format';
/** Première case libre de la planche A4 entamée, mémorisée après une impression confirmée. */
const NEXT_CELL_KEY = 'ofs-label-next-cell';
/** Aperçu « queue de rat » : au-delà, seules les premières étiquettes sont dessinées à l'écran (toutes s'impriment). */
const QUEUE_PREVIEW_MAX = 40;

const STATE_LABEL: Record<LabelState, string> = { never: 'Jamais imprimée', price_changed: 'Prix changé', ok: 'Imprimée' };
const clampInt = (v: string, min: number, max: number, fallback: number) => Math.min(max, Math.max(min, Math.round(Number(v)) || fallback));

/**
 * Impression d'étiquettes (docs/4_UI_UX.md §7) : QR `ofs:p:{ref}` + référence + prix.
 * Source : `?ids=a,b,c` (sélection), `?lot=` (lot de fabrication), `?import=` (import), sinon les étiquettes à imprimer
 * (pièces en stock jamais étiquetées ou dont le prix a changé). Filtres `emplacement`, `modele` repris de la liste.
 */
function Labels() {
  const params = useSearchParams();
  const ids = useMemo(() => (params.get('ids') ?? '').split(',').filter(Boolean), [params]);
  const lotId = params.get('lot');
  const importId = params.get('import');
  const explicit = ids.length > 0 || !!lotId || !!importId;

  const all = useTable('pieces');
  const batches = useById('productionBatches');
  const models = useById('models');
  const locations = useTable('locations');
  const importBatches = useTable('importBatches');
  const states = usePieceStates();
  const locationNames = useLocationNames();

  const [scope, setScope] = useUrlParam<'todo' | 'stock'>('vue', 'todo');
  const [q, setQ] = useState('');
  const [location, setLocation] = useState(params.get('emplacement') ?? '');
  const [modelId, setModelId] = useState(params.get('modele') ?? '');
  const [batchId, setBatchId] = useState('');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [qtyOverride, setQtyOverride] = useState<Map<string, number>>(new Map());
  const [format, setFormat] = useState<LabelFormat>('queue');
  const [showPrice, setShowPrice] = useState(true);
  const [skip, setSkip] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [markOnly, setMarkOnly] = useState(false);
  useEffect(() => {
    setMounted(true);
    const f = localStorage.getItem(FORMAT_KEY);
    if (f === 'queue' || f === 'a4') setFormat(f);
    const cell = Number(localStorage.getItem(NEXT_CELL_KEY));
    if (Number.isInteger(cell) && cell > 0 && cell < PER_SHEET) setSkip(cell);
  }, []);
  const chooseFormat = (f: LabelFormat) => { setFormat(f); localStorage.setItem(FORMAT_KEY, f); };

  // Pièces de la source, avant filtres.
  const source = useMemo(() => {
    const byId = new Map(all.filter((p) => !p.deletedAt).map((p) => [p.id, p]));
    const pick = (list: readonly string[]) => list.map((id) => byId.get(id)).filter((p): p is Piece => !!p);
    if (ids.length) return pick(ids);
    if (lotId) return pick(batches.get(lotId)?.pieceIds ?? []);
    if (importId) return pick(importedPieceIds(db(), importId));
    return [...byId.values()]
      .filter((p) => (scope === 'todo' ? needsLabel(p, states.get(p.id)) : !!states.get(p.id)?.inStock))
      .sort((a, b) => a.ref.localeCompare(b.ref, 'fr'));
  }, [all, ids, lotId, importId, batches, scope, states, importBatches]); // eslint-disable-line react-hooks/exhaustive-deps

  const pieces = useMemo(() => source.filter((p) =>
    (!location || states.get(p.id)?.locationId === location) &&
    (!modelId || p.modelId === modelId) &&
    (!batchId || p.batchId === batchId) &&
    matches(`${p.ref} ${p.label}`, q)), [source, states, location, modelId, batchId, q]);
  // Compteurs des deux vues (sans source explicite) : à imprimer / toutes en stock.
  const scopeCounts = useMemo(() => {
    let todo = 0, stock = 0;
    for (const p of all) {
      if (p.deletedAt) continue;
      const s = states.get(p.id);
      if (s?.inStock) stock++;
      if (needsLabel(p, s)) todo++;
    }
    return { todo, stock };
  }, [all, states]);
  // « Toutes les pièces en stock » sert à réimprimer quelques pièces : rien de coché au départ.
  const stockLoaded = source.length > 0;
  useEffect(() => {
    if (explicit) return;
    setExcluded(scope === 'stock' ? new Set(source.map((p) => p.id)) : new Set());
  }, [scope, stockLoaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const filtered = !!location || !!modelId || !!batchId || !!q.trim();
  const clearFilters = () => { setLocation(''); setModelId(''); setBatchId(''); setQ(''); };

  const qtyOf = (p: Piece) => qtyOverride.get(p.id) ?? defaultLabelQty(p, states.get(p.id));
  const chosen = pieces.filter((p) => !excluded.has(p.id));
  const labels = useMemo(() => chosen.flatMap((p) => Array.from({ length: qtyOf(p) }, () => p)), [chosen, qtyOverride, states]); // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useMemo(() => layoutSheets(labels, format === 'a4' ? skip : 0, PER_SHEET), [labels, skip, format]);

  // Options de filtre : seulement celles présentes dans la source.
  const filterOptions = useMemo(() => {
    const locs = new Set(source.map((p) => states.get(p.id)?.locationId).filter(Boolean) as string[]);
    const mods = new Set(source.map((p) => p.modelId).filter(Boolean) as string[]);
    const lots = new Set(source.map((p) => p.batchId).filter(Boolean) as string[]);
    return {
      locations: locations.filter((l) => locs.has(l.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      models: [...mods].map((id) => models.get(id)).filter((m) => !!m).sort((a, b) => a!.name.localeCompare(b!.name, 'fr')),
      lots: [...lots].map((id) => batches.get(id)).filter((b) => !!b).sort((a, b) => b!.at.localeCompare(a!.at)),
    };
  }, [source, states, locations, models, batches]);

  const resetChecks = () => setExcluded(!explicit && scope === 'stock' ? new Set(source.map((p) => p.id)) : new Set());
  const toggle = (id: string) => setExcluded((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allChosen = pieces.length > 0 && chosen.length === pieces.length;
  const setQty = (id: string, v: string) => setQtyOverride((cur) => new Map(cur).set(id, clampInt(v, 1, 99, 1)));

  const print = () => {
    window.print();
    // L'impression peut avoir été annulée : on demande avant de marquer quoi que ce soit.
    setConfirm(true);
  };
  const markPrinted = async (withPrice: boolean) => {
    const n = await markLabelsPrinted(db(), chosen.map((p) => p.id), { withPrice });
    if (format === 'a4') {
      const next = nextStartCell(skip, labels.length, PER_SHEET);
      localStorage.setItem(NEXT_CELL_KEY, String(next));
      setSkip(next);
    }
    resetChecks();
    setQtyOverride(new Map());
    toast.success(`${n} pièce${n > 1 ? 's' : ''} marquée${n > 1 ? 's' : ''} « étiquette imprimée »`);
  };

  const back = <BackToList path="/pieces" label="Pièces" />;
  const sourceLabel = ids.length
    ? `${ids.length} pièce${ids.length > 1 ? 's' : ''} sélectionnée${ids.length > 1 ? 's' : ''}`
    : lotId ? `Lot ${batches.get(lotId)?.number ?? ''}`
    : importId ? 'Pièces de l’import' : null;
  const pageCss = format === 'queue' ? '@page { size: 22mm 10mm; margin: 0; }' : '@page { size: A4 portrait; margin: 0; }';

  return (
    <div className="space-y-5">
      {back}
      <PageHeader
        title="Étiquettes"
        description={`${labels.length} étiquette${labels.length > 1 ? 's' : ''} · ${chosen.length} pièce${chosen.length > 1 ? 's' : ''}${format === 'a4' && labels.length ? ` · ${sheets.length} planche${sheets.length > 1 ? 's' : ''} A4` : ''} · le QR se lit avec le scanner de l’app, même hors ligne.`}
        actions={
          <>
            <Button variant="ghost" disabled={!chosen.length} onClick={() => setMarkOnly(true)}><CheckCheck /> Déjà étiquetées</Button>
            <Button disabled={!labels.length} onClick={print}><Printer /> Imprimer{labels.length ? ` (${labels.length})` : ''}</Button>
          </>
        }
      />

      <Card>
        <CardHeader
          title="Pièces"
          description={sourceLabel ? <>{sourceLabel} · <Link className="underline" href="/pieces/etiquettes">Voir toutes les étiquettes à imprimer</Link></> : scope === 'stock' ? 'Cochez les pièces dont l’étiquette est à refaire (perdue, abîmée).' : 'Pièces en stock dont l’étiquette n’a jamais été imprimée ou dont le prix a changé depuis.'}
        />
        <CardBody className="space-y-3">
          {!explicit && (
            <FilterChips
              label="Pièces à afficher"
              value={scope}
              onChange={(v) => setScope(v)}
              options={[
                { value: 'todo', label: 'Étiquettes à imprimer', count: scopeCounts.todo, tone: 'warning' },
                { value: 'stock', label: 'Toutes les pièces en stock', count: scopeCounts.stock },
              ]}
            />
          )}
          <SearchInput value={q} onChange={setQ} placeholder="Référence ou modèle" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Emplacement">
              <NativeSelect value={location} onChange={(e) => setLocation(e.target.value)}>
                <option value="">Tous</option>
                {filterOptions.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Modèle">
              <NativeSelect value={modelId} onChange={(e) => setModelId(e.target.value)}>
                <option value="">Tous</option>
                {filterOptions.models.map((m) => <option key={m!.id} value={m!.id}>{m!.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Lot">
              <NativeSelect value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">Tous</option>
                {filterOptions.lots.map((b) => <option key={b!.id} value={b!.id}>{b!.number} · {fmtDate(b!.at.slice(0, 10))}</option>)}
              </NativeSelect>
            </Field>
          </div>

          {pieces.length === 0 ? (
            <EmptyState
              icon={<Tags />}
              title={filtered ? 'Aucune pièce dans ce filtre' : !explicit && scope === 'todo' ? 'Toutes les étiquettes sont imprimées' : 'Aucune pièce à étiqueter'}
              description={!explicit && !filtered ? 'Les pièces créées par un lot ou un import apparaissent ici tant que leur étiquette n’est pas imprimée.' : undefined}
              action={filtered
                ? <Button variant="outline" onClick={clearFilters}>Effacer les filtres</Button>
                : !explicit && scope === 'todo' && scopeCounts.stock > 0
                  ? <Button variant="outline" onClick={() => setScope('stock')}>Réimprimer une pièce en stock</Button>
                  : <Button asChild variant="outline"><Link href="/pieces">Voir les pièces</Link></Button>}
            />
          ) : (
            <div className="border">
              <div className="flex items-center gap-3 border-b px-3 py-2 text-[12.5px] text-muted-foreground">
                <input type="checkbox" aria-label="Tout cocher" className="size-4 accent-[var(--primary)]" checked={allChosen} onChange={() => setExcluded((cur) => { const n = new Set(cur); for (const p of pieces) { if (allChosen) n.add(p.id); else n.delete(p.id); } return n; })} />
                <span className="flex-1">{chosen.length} sur {pieces.length} cochée{chosen.length > 1 ? 's' : ''}</span>
                <span>Étiquettes</span>
              </div>
              <ul className="max-h-[22rem] divide-y overflow-y-auto">
                {pieces.map((p) => {
                  const st = labelState(p);
                  const s = states.get(p.id);
                  return (
                    <li key={p.id} className={cn('flex items-center gap-3 px-3 py-1.5', excluded.has(p.id) && 'opacity-50')}>
                      <input type="checkbox" aria-label={`Imprimer ${p.ref}`} className="size-4 accent-[var(--primary)]" checked={!excluded.has(p.id)} onChange={() => toggle(p.id)} />
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[13px] font-medium">{p.ref}</p>
                        <p className="truncate text-[12px] text-muted-foreground">{p.label}{s?.locationId && s.inStock && s.locationId !== 'workshop' ? ` · ${locationNames.get(s.locationId) ?? ''}` : ''}</p>
                      </div>
                      <span className="hidden font-mono text-[12.5px] sm:inline">{money(p.pricePublicCents)}</span>
                      <StatusPill tone={st === 'ok' ? 'success' : st === 'price_changed' ? 'warning' : 'neutral'} className="hidden w-32 justify-center sm:inline-flex">
                        {st === 'ok' && p.labelPrintedAt ? `Imprimée le ${fmtDate(p.labelPrintedAt.slice(0, 10))}` : STATE_LABEL[st]}
                      </StatusPill>
                      <Input aria-label={`Étiquettes pour ${p.ref}`} inputMode="numeric" className="h-8 w-14 text-right font-mono" value={qtyOf(p)} onChange={(e) => setQty(p.id, e.target.value)} />
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Format" />
        <CardBody className="grid gap-4 sm:grid-cols-4">
          <Field label="Étiquettes" className="sm:col-span-2">
            <NativeSelect value={format} onChange={(e) => chooseFormat(e.target.value as LabelFormat)}>
              <option value="queue">Queue de rat 22 × 10 mm (imprimante thermique)</option>
              <option value="a4">Planche A4 · 65 étiquettes 38,1 × 21,2 mm</option>
            </NativeSelect>
          </Field>
          <Field label="Exemplaires par pièce" hint="Une série propose une étiquette par exemplaire en stock">
            <Input inputMode="numeric" className="text-right font-mono" placeholder="1" onChange={(e) => { const v = e.target.value; setQtyOverride(v ? new Map(pieces.map((p) => [p.id, clampInt(v, 1, 99, 1)])) : new Map()); }} />
          </Field>
          {format === 'a4' && (
            <Field label="Commencer à l’étiquette n°" hint="Planche déjà entamée : cases 1 à 65, ligne par ligne">
              <Input inputMode="numeric" className="text-right font-mono" value={skip + 1} onChange={(e) => setSkip(clampInt(e.target.value, 1, PER_SHEET, 1) - 1)} />
            </Field>
          )}
          <div className="sm:col-span-4">
            <Switch checked={showPrice} onCheckedChange={setShowPrice} label="Afficher le prix public" />
          </div>
          <p className="text-[12.5px] text-muted-foreground sm:col-span-4">
            Dans la fenêtre d’impression : échelle 100 %, sans marges, sans en-têtes ni pieds de page. Faites un essai sur papier ordinaire et vérifiez que le QR se lit à l’appareil photo.
          </p>
        </CardBody>
      </Card>

      {labels.length > 0 && (
        <Card>
          <CardHeader title="Aperçu" description={format === 'a4' ? `${sheets.length} planche${sheets.length > 1 ? 's' : ''}${skip ? ` · la première commence à la case ${skip + 1}` : ''}` : `Taille réelle × 3${labels.length > QUEUE_PREVIEW_MAX ? ` · ${QUEUE_PREVIEW_MAX} premières sur ${labels.length}` : ''}`} />
          <CardBody>
            {format === 'queue' ? (
              <div className="flex flex-wrap gap-6">
                {labels.slice(0, QUEUE_PREVIEW_MAX).map((p, i) => (
                  <div key={i} className="origin-top-left border border-dashed border-foreground/30" style={{ width: '66mm', height: '30mm' }}>
                    <div style={{ transform: 'scale(3)', transformOrigin: 'top left' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="mx-auto w-fit space-y-4">
                  {sheets.map((cells, i) => (
                    <div key={i} className="space-y-1">
                      <p className="text-[12.5px] text-muted-foreground">Planche {i + 1} / {sheets.length}</p>
                      <Sheet cells={cells} showPrice={showPrice} preview />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="Les étiquettes sont-elles bien sorties ?" description={`Si oui, ${chosen.length} pièce${chosen.length > 1 ? 's sont marquées' : ' est marquée'} « étiquette imprimée » et sort${chosen.length > 1 ? 'ent' : ''} de la liste des étiquettes à imprimer. Impression annulée ou ratée : rien n’est marqué, vous pourrez relancer.`}>
          {format === 'a4' && <p className="text-[13.5px] text-muted-foreground">Planche entamée : la prochaine impression commencera à la case {nextStartCell(skip, labels.length, PER_SHEET) + 1}.</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Non, rien à marquer</Button>
            <Button onClick={async () => { await markPrinted(showPrice); setConfirm(false); }}>Oui, elles sont sorties</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={markOnly} onOpenChange={setMarkOnly}>
        <DialogContent title="Marquer comme déjà étiquetées ?" description={`Pour des pièces déjà étiquetées avant OrfèSync : ${chosen.length} pièce${chosen.length > 1 ? 's' : ''} sorte${chosen.length > 1 ? 'nt' : ''} de la liste sans rien imprimer. Le prix actuel est retenu comme prix de l’étiquette.`}>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMarkOnly(false)}>Annuler</Button>
            <Button onClick={async () => { const n = await markLabelsPrinted(db(), chosen.map((p) => p.id), { withPrice: true }); setMarkOnly(false); resetChecks(); toast.success(`${n} pièce${n > 1 ? 's' : ''} marquée${n > 1 ? 's' : ''} « étiquette imprimée »`); }}>Marquer {chosen.length} pièce{chosen.length > 1 ? 's' : ''}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {mounted && createPortal(
        <div className="ofs-print">
          <style>{`
            @media screen { .ofs-print { display: none; } }
            @media print {
              ${pageCss}
              html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; }
              body > *:not(.ofs-print) { display: none !important; }
              .ofs-print { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              .ofs-print .ofs-page { break-after: page; page-break-after: always; overflow: hidden; }
              .ofs-print .ofs-page:last-child { break-after: auto; page-break-after: auto; }
            }
          `}</style>
          {format === 'queue'
            ? labels.map((p, i) => <div key={i} className="ofs-page" style={{ width: '22mm', height: '10mm' }}><PieceLabel piece={p} format="queue" showPrice={showPrice} /></div>)
            : sheets.map((cells, i) => <Sheet key={i} cells={cells} showPrice={showPrice} />)}
        </div>,
        document.body,
      )}
    </div>
  );
}

function Sheet({ cells, showPrice, preview }: { cells: (Piece | null)[]; showPrice: boolean; preview?: boolean }) {
  return (
    <div
      className={preview ? 'border bg-white shadow-sheet' : 'ofs-page'}
      style={{
        width: '210mm',
        height: '297mm',
        boxSizing: 'border-box',
        paddingTop: `${SHEET.top}mm`,
        paddingLeft: `${SHEET.left}mm`,
        display: 'grid',
        gridTemplateColumns: `repeat(${SHEET.cols}, ${SHEET.w}mm)`,
        gridAutoRows: `${SHEET.h}mm`,
        columnGap: `${SHEET.gapX}mm`,
        rowGap: `${SHEET.gapY}mm`,
        alignContent: 'start',
      }}
    >
      {cells.map((p, i) => (
        <div key={i} className={preview ? 'outline outline-1 -outline-offset-1 outline-foreground/10' : undefined}>
          {p && <PieceLabel piece={p} format="a4" showPrice={showPrice} />}
        </div>
      ))}
    </div>
  );
}

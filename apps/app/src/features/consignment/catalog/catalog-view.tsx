'use client';
/**
 * Catalogue de dépôt (docs/15_CATALOGUE_DEPOT.md) : un seul composant pour le catalogue public (`/c/[jeton]`),
 * la page de gestion de la boutique (`/depot/[jeton]`) et l'aperçu dans l'app (données locales, rien de publié).
 * Aucune donnée locale ici : tout vient du contenu publié (`CatalogPayload`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog as D } from 'radix-ui';
import { ArrowDownUp, Check, ChevronLeft, ChevronRight, Copy, Download, FileText, LayoutGrid, Printer, Rows3, X } from 'lucide-react';
import {
  autoView,
  categoryLabel,
  groupCatalog,
  metalLabel,
  monogram,
  priceRange,
  readableAccent,
  variantDetails,
  type CatalogModelView,
  type CatalogPayload,
  type CatalogPiece,
} from '@orfesync/consignment';
import { QrCode } from '@/components/qr';
import { cn } from '@/lib/utils';
import { PortalPieceActions } from '../portal-actions';

export type CatalogMode = 'public' | 'manage' | 'preview';
export interface PieceState { sold: boolean; at?: string; canCancel?: boolean }

const eur = (c: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: c % 100 ? 2 : 0 }).format(c / 100);
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const short = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const norm = (s: string) => s.trim().toUpperCase();
const VIEW_KEY = 'ofs-catalog-view';

type Sort = 'default' | 'price-asc' | 'price-desc';
type TableSort = { key: 'model' | 'ref' | 'price' | 'status'; dir: 1 | -1 };

export interface CatalogViewProps {
  payload: CatalogPayload;
  /** Réf. vendues (publication + déclarations postérieures). */
  soldRefs: string[];
  mode: CatalogMode;
  /** Page de gestion : jeton (actions « Vendue ») et état de chaque pièce. */
  token?: string;
  pieceStates?: Record<string, PieceState>;
  /** Liens parrainés (pied OrfèSync, encadrés). */
  links?: { home: string; shops: string; signup: string };
  /** Adresse de la page de gestion (fiche d'accès, QR). */
  manageUrl?: string;
  /** Aperçu dans l'app : fermer. */
  onClose?: () => void;
}

export function CatalogView({ payload, soldRefs, mode, token, pieceStates, links, manageUrl, onClose }: CatalogViewProps) {
  const models = useMemo(() => groupCatalog(payload, soldRefs), [payload, soldRefs]);
  const accent = readableAccent(payload.workshop.accent);
  const manage = mode === 'manage';
  const open = payload.status === 'active';
  const range = priceRange(models);
  const soldSet = useMemo(() => new Set(soldRefs.map(norm)), [soldRefs]);
  const availableCount = models.reduce((s, m) => s + m.available, 0);
  const soldCount = payload.pieces.length - availableCount;

  // ---- vue : automatique, puis choix retenu
  const [view, setView] = useState<'cards' | 'table'>(() => (manage ? 'table' : autoView(models)));
  useEffect(() => {
    try {
      const v = localStorage.getItem(`${VIEW_KEY}-${mode}`);
      if (v === 'cards' || v === 'table') setView(v);
    } catch {
      /* stockage indisponible */
    }
  }, [mode]);
  const chooseView = (v: 'cards' | 'table') => {
    setView(v);
    try {
      localStorage.setItem(`${VIEW_KEY}-${mode}`, v);
    } catch {
      /* rien */
    }
  };

  // ---- filtres
  const facets = useMemo(() => {
    const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];
    return {
      collections: uniq(models.map((m) => m.collection)),
      categories: uniq(models.map((m) => m.category)),
      metals: uniq(models.flatMap((m) => m.variants.map((v) => metalLabel(v.metal, v.fineness)))),
    };
  }, [models]);
  const [collection, setCollection] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [metal, setMetal] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('default');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'sold'>('all');

  const shown = useMemo(() => {
    let list = models.filter(
      (m) =>
        (!collection || m.collection === collection) &&
        (!category || m.category === category) &&
        (!metal || m.variants.some((v) => metalLabel(v.metal, v.fineness) === metal)),
    );
    if (sort !== 'default') {
      const k = sort === 'price-asc' ? 1 : -1;
      list = [...list].sort((a, b) => Number(a.soldOut) - Number(b.soldOut) || k * (a.minPriceCents - b.minPriceCents));
    }
    return list;
  }, [models, collection, category, metal, sort]);

  // ---- fiche (fenêtre) synchronisée avec l'adresse : ?m={modèle} ou ?ref={réf.}
  const [openId, setOpenId] = useState<string | null>(null);
  const pushed = useRef(false);
  useEffect(() => {
    if (mode === 'preview') return;
    const read = () => {
      const q = new URLSearchParams(location.search);
      const ref = q.get('ref');
      const m = q.get('m') ?? (ref ? payload.pieces.find((p) => norm(p.ref) === norm(ref))?.modelId : null);
      const known = m && models.some((x) => x.id === m) ? m : null;
      if (!known) pushed.current = false;
      setOpenId(known);
    };
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [mode, models, payload.pieces]);
  const openModel = useCallback(
    (id: string) => {
      setOpenId(id);
      if (mode === 'preview') return;
      const u = new URL(location.href);
      u.searchParams.delete('ref');
      u.searchParams.set('m', id);
      history.pushState(null, '', u);
      pushed.current = true;
    },
    [mode],
  );
  const closeModel = useCallback(() => {
    setOpenId(null);
    if (mode === 'preview') return;
    if (pushed.current) {
      pushed.current = false;
      history.back();
    } else {
      const u = new URL(location.href);
      u.searchParams.delete('m');
      u.searchParams.delete('ref');
      history.replaceState(null, '', u);
    }
  }, [mode]);
  const current = models.find((m) => m.id === openId) ?? null;

  // ---- impression : catalogue / liste, ou fiche d'accès (gestion)
  const [printing, setPrinting] = useState<'page' | 'access'>('page');
  const print = (what: 'page' | 'access') => {
    setPrinting(what);
    setTimeout(() => {
      window.print();
      setPrinting('page');
    }, 60);
  };

  const total = (list: CatalogModelView[]) => list.reduce((s, m) => s + m.variants.reduce((t, v) => t + v.available.reduce((u, p) => u + p.pricePublicCents, 0), 0), 0);

  return (
    <div className="catalog min-h-dvh bg-background text-foreground" style={{ ['--cat' as string]: accent }}>
      {mode === 'preview' && (
        <div className="sticky top-0 z-30 flex items-center gap-3 border-b bg-surface/95 px-4 py-2.5 backdrop-blur print:hidden">
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Aperçu</span>
          <span className="truncate text-[13px] text-muted-foreground">La boutique verra exactement cette page. Rien n’est publié.</span>
          {onClose && (
            <button type="button" onClick={onClose} className="ml-auto grid size-10 shrink-0 place-items-center hover:bg-muted" aria-label="Fermer l’aperçu">
              <X className="size-5" />
            </button>
          )}
        </div>
      )}

      <div className={cn('mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8', printing === 'access' && 'print:hidden')}>
        <Header payload={payload} accent={accent} count={availableCount} range={range} manage={manage} />

        {manage && (
          <ManageBand
            payload={payload}
            available={availableCount}
            sold={soldCount}
            value={total(models)}
            onPrintAccess={() => print('access')}
            onCsv={() => downloadCsv(payload, soldSet, pieceStates)}
          />
        )}

        {/* Barre d'outils */}
        <div className="sticky top-0 z-20 -mx-4 mb-5 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 print:hidden" style={mode === 'preview' ? { top: 57 } : undefined}>
          <div className="flex flex-1 flex-wrap items-center gap-1.5">
            {manage && (
              <>
                <Chip on={statusFilter === 'all'} onClick={() => setStatusFilter('all')} accent={accent}>Tout</Chip>
                <Chip on={statusFilter === 'available'} onClick={() => setStatusFilter('available')} accent={accent}>En boutique</Chip>
                <Chip on={statusFilter === 'sold'} onClick={() => setStatusFilter('sold')} accent={accent}>Vendues</Chip>
                <span className="mx-1 h-5 w-px bg-border" />
              </>
            )}
            {facets.categories.length > 1 && facets.categories.map((c) => (
              <Chip key={c} on={category === c} onClick={() => setCategory(category === c ? null : c)} accent={accent}>{categoryLabel(c, true)}</Chip>
            ))}
            {facets.collections.length > 1 && facets.collections.map((c) => (
              <Chip key={c} on={collection === c} onClick={() => setCollection(collection === c ? null : c)} accent={accent}>{c}</Chip>
            ))}
            {facets.metals.length > 1 && facets.metals.map((c) => (
              <Chip key={c} on={metal === c} onClick={() => setMetal(metal === c ? null : c)} accent={accent}>{c}</Chip>
            ))}
          </div>
          <div className="flex items-center gap-1">
            {view === 'cards' && (
              <button
                type="button"
                onClick={() => setSort(sort === 'default' ? 'price-asc' : sort === 'price-asc' ? 'price-desc' : 'default')}
                className="inline-flex min-h-10 items-center gap-1.5 px-2.5 text-[13px] text-muted-foreground hover:text-foreground"
              >
                <ArrowDownUp className="size-4" />
                {sort === 'default' ? 'Trier' : sort === 'price-asc' ? 'Prix croissant' : 'Prix décroissant'}
              </button>
            )}
            <div className="flex border" role="group" aria-label="Affichage">
              <button type="button" onClick={() => chooseView('cards')} aria-pressed={view === 'cards'} className={cn('grid size-10 place-items-center', view === 'cards' ? 'text-white' : 'text-muted-foreground hover:bg-muted')} style={view === 'cards' ? { background: accent } : undefined} title="Catalogue">
                <LayoutGrid className="size-4" />
                <span className="sr-only">Catalogue</span>
              </button>
              <button type="button" onClick={() => chooseView('table')} aria-pressed={view === 'table'} className={cn('grid size-10 place-items-center border-l', view === 'table' ? 'text-white' : 'text-muted-foreground hover:bg-muted')} style={view === 'table' ? { background: accent } : undefined} title="Liste">
                <Rows3 className="size-4" />
                <span className="sr-only">Liste</span>
              </button>
            </div>
            <button type="button" onClick={() => print('page')} className="grid size-10 place-items-center text-muted-foreground hover:bg-muted hover:text-foreground" title="Imprimer ou enregistrer en PDF (choisir « Enregistrer au format PDF » comme imprimante)">
              <Printer className="size-4" />
              <span className="sr-only">Imprimer ou PDF</span>
            </button>
          </div>
        </div>

        {shown.length === 0 ? (
          <p className="py-16 text-center text-muted-foreground">Aucune pièce ne correspond à ces filtres.</p>
        ) : view === 'cards' ? (
          <Cards models={shown} shop={payload.shop} accent={accent} onOpen={openModel} />
        ) : (
          <Table
            models={shown}
            mode={mode}
            soldSet={soldSet}
            pieceStates={pieceStates}
            statusFilter={statusFilter}
            onOpen={openModel}
            token={token}
            canDeclare={manage && open}
            accent={accent}
            stickyTop={mode === 'preview' ? 122 : 65}
          />
        )}

        {manage && !open && <p className="mt-6 text-center text-[13px] font-medium text-warning">Retour du dépôt en cours : les déclarations sont fermées.</p>}

        <Footer payload={payload} mode={mode} links={links} accent={accent} />
      </div>

      {manage && manageUrl && printing === 'access' && <AccessSheet payload={payload} manageUrl={manageUrl} accent={accent} />}

      <ProductSheet
        model={current}
        payload={payload}
        accent={accent}
        mode={mode}
        soldSet={soldSet}
        pieceStates={pieceStates}
        token={token}
        canDeclare={manage && open}
        onClose={closeModel}
      />
    </div>
  );
}

/* ================================================================== en-tête */

function Mark({ payload, accent, size = 56 }: { payload: CatalogPayload; accent: string; size?: number }) {
  const w = payload.workshop;
  return w.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={w.logo} alt={w.name} style={{ height: size, maxWidth: size * 3.2 }} className="w-auto object-contain" />
  ) : (
    <span className="grid shrink-0 place-items-center font-mono font-medium tracking-wide text-white" style={{ width: size, height: size, background: accent, fontSize: size * 0.34 }}>
      {monogram(w.name)}
    </span>
  );
}

function Header({ payload, accent, count, range, manage }: { payload: CatalogPayload; accent: string; count: number; range: { min: number; max: number } | null; manage: boolean }) {
  const w = payload.workshop;
  return (
    <header className="pt-8 pb-6 sm:pt-12 sm:pb-8 print:pt-0 print:pb-4">
      <div className="flex items-center gap-4">
        <Mark payload={payload} accent={accent} />
        <div className="min-w-0">
          <p className="display truncate text-[22px] leading-tight sm:text-[26px]">{w.name}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted-foreground">
            {w.city && <span>{w.city}</span>}
            {w.instagram && <a href={instagramUrl(w.instagram)} target="_blank" rel="noopener" className="hover:underline print:hidden">@{w.instagram.replace(/^@|^https?:\/\/(www\.)?instagram\.com\//g, '').replace(/\/$/, '')}</a>}
            {w.website && <a href={w.website.startsWith('http') ? w.website : `https://${w.website}`} target="_blank" rel="noopener" className="hover:underline print:hidden">{w.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>}
          </p>
        </div>
      </div>
      <div className="mt-8 border-t pt-6 sm:mt-10" style={{ borderColor: accent }}>
        <p className="font-mono text-[11.5px] uppercase tracking-[0.1em]" style={{ color: accent }}>{manage ? `Gestion du dépôt n° ${payload.number}` : 'Pièces en dépôt'}</p>
        <h1 className="display mt-2 text-[30px] leading-[1.05] sm:text-[44px]">
          {manage ? <>Le dépôt chez {payload.shop}</> : <>Disponibles chez {payload.shop}</>}
        </h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          {count} pièce{count > 1 ? 's' : ''}
          {range && <> · {range.min === range.max ? eur(range.min) : `de ${eur(range.min)} à ${eur(range.max)}`}</>}
          {!manage && <> · fait main par {w.name}</>}
        </p>
      </div>
    </header>
  );
}

const instagramUrl = (v: string) => (v.startsWith('http') ? v : `https://instagram.com/${v.replace(/^@/, '')}`);

function ManageBand({ payload, available, sold, value, onPrintAccess, onCsv }: { payload: CatalogPayload; available: number; sold: number; value: number; onPrintAccess: () => void; onCsv: () => void }) {
  const days = Math.round((Date.parse(`${payload.dueDate}T12:00:00Z`) - Date.now()) / 864e5);
  const [copied, setCopied] = useState(false);
  return (
    <section className="mb-6 grid gap-px border bg-border sm:grid-cols-2 lg:grid-cols-4 print:mb-4">
      <Stat label="En boutique" value={String(available)} />
      <Stat label="Vendues" value={String(sold)} />
      <Stat label="Valeur en boutique" value={eur(value)} hint="prix public" />
      <Stat label="Échéance" value={day(payload.dueDate)} hint={days > 0 ? `dans ${days} jour${days > 1 ? 's' : ''}` : days === 0 ? 'aujourd’hui' : `dépassée de ${-days} j`} />
      <div className="flex flex-wrap items-center gap-2 bg-surface p-3 sm:col-span-2 lg:col-span-4 print:hidden">
        <p className="mr-auto text-[13px] text-muted-foreground">Une pièce vendue ? Touchez « Vendue » : {payload.workshop.name} est prévenu(e). Annulable {payload.cancelHours} h.</p>
        {payload.catalogUrl && (
          <button
            type="button"
            className="inline-flex min-h-10 items-center gap-1.5 border px-3 text-[13px] hover:bg-muted"
            onClick={async () => {
              await navigator.clipboard.writeText(payload.catalogUrl!);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Lien du catalogue (à partager)
          </button>
        )}
        <button type="button" onClick={onPrintAccess} className="inline-flex min-h-10 items-center gap-1.5 border px-3 text-[13px] hover:bg-muted"><FileText className="size-4" /> Fiche d’accès (PDF)</button>
        <button type="button" onClick={onCsv} className="inline-flex min-h-10 items-center gap-1.5 border px-3 text-[13px] hover:bg-muted"><Download className="size-4" /> Liste (CSV)</button>
      </div>
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-surface p-4">
      <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className="mt-1 text-[20px] font-medium tracking-tight">{value}</p>
      {hint && <p className="text-[12.5px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Chip({ on, onClick, accent, children }: { on: boolean; onClick: () => void; accent: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn('inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] transition-colors pointer-coarse:min-h-10', on ? 'text-white' : 'bg-surface hover:bg-muted')}
      style={on ? { background: accent, borderColor: accent } : undefined}
    >
      {children}
    </button>
  );
}

/* ================================================================== cartes */

function variantChips(m: CatalogModelView): string[] {
  const live = m.variants.filter((v) => v.available.length || m.soldOut);
  if (live.length < 2) return [];
  return live.map((v) => v.size || v.finish || v.label).filter((x, i, a) => a.indexOf(x) === i).slice(0, 5);
}

function Cards({ models, shop, accent, onOpen }: { models: CatalogModelView[]; shop: string; accent: string; onOpen: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4 print:grid-cols-3 print:gap-y-5">
      {models.map((m) => {
        const chips = variantChips(m);
        return (
          <li key={m.id} className="break-inside-avoid">
            <button type="button" onClick={() => onOpen(m.id)} className="group block w-full text-left">
              <div className="relative aspect-square overflow-hidden bg-muted">
                {m.gallery[0] ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.gallery[0]} alt={m.name} loading="lazy" className={cn('absolute inset-0 size-full object-cover transition duration-500', m.gallery[1] && 'group-hover:opacity-0', m.soldOut && 'opacity-50 grayscale')} />
                    {m.gallery[1] && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.gallery[1]} alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-0 transition duration-500 group-hover:opacity-100 print:hidden" />
                    )}
                  </>
                ) : (
                  <div className="grid size-full place-items-center p-4 text-center font-mono text-[12px] uppercase tracking-[0.08em] text-muted-foreground">{categoryLabel(m.category) || m.name}</div>
                )}
                {m.soldOut && <span className="absolute left-2 top-2 bg-surface/95 px-2 py-1 text-[11.5px] font-medium">Plus disponible chez {shop}</span>}
                {!m.soldOut && m.available > 1 && <span className="absolute right-2 top-2 bg-surface/90 px-1.5 py-0.5 font-mono text-[11px]">× {m.available}</span>}
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p className="truncate text-[15px] font-medium group-hover:underline" style={{ textDecorationColor: accent }}>{m.name}</p>
                <p className="shrink-0 font-mono text-[14px]">{m.minPriceCents === m.maxPriceCents ? eur(m.minPriceCents) : `dès ${eur(m.minPriceCents)}`}</p>
              </div>
              <p className="truncate text-[12.5px] text-muted-foreground">{[m.collection, categoryLabel(m.category)].filter(Boolean).join(' · ')}</p>
              {chips.length > 0 && (
                <p className="mt-1.5 flex flex-wrap gap-1">
                  {chips.map((c) => <span key={c} className="border px-1.5 py-0.5 text-[11.5px] text-muted-foreground">{c}</span>)}
                </p>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ================================================================== tableau */

interface Row { model: CatalogModelView; piece: CatalogPiece; variant: string; details: string; sold: boolean; soldAt?: string; canCancel: boolean; photo?: string }

function Table({ models, mode, soldSet, pieceStates, statusFilter, onOpen, token, canDeclare, accent, stickyTop }: {
  models: CatalogModelView[];
  mode: CatalogMode;
  soldSet: Set<string>;
  pieceStates?: Record<string, PieceState>;
  statusFilter: 'all' | 'available' | 'sold';
  onOpen: (id: string) => void;
  token?: string;
  canDeclare: boolean;
  accent: string;
  stickyTop: number;
}) {
  const manage = mode === 'manage';
  const [tsort, setTsort] = useState<TableSort>({ key: 'model', dir: 1 });
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const m of models)
      for (const v of m.variants)
        for (const p of [...v.available, ...(manage ? v.sold : [])]) {
          const st = pieceStates?.[norm(p.ref)];
          const sold = st ? st.sold : soldSet.has(norm(p.ref));
          out.push({ model: m, piece: p, variant: v.label, details: variantDetails(v).join(' · '), sold, soldAt: st?.at, canCancel: !!st?.canCancel, photo: p.photo ?? m.gallery[0] });
        }
    const filtered = out.filter((r) => statusFilter === 'all' || (statusFilter === 'sold') === r.sold);
    const k = tsort.dir;
    return filtered.sort((a, b) => {
      if (tsort.key === 'price') return k * (a.piece.pricePublicCents - b.piece.pricePublicCents);
      if (tsort.key === 'ref') return k * a.piece.ref.localeCompare(b.piece.ref);
      if (tsort.key === 'status') return k * (Number(a.sold) - Number(b.sold));
      return k * (a.model.name.localeCompare(b.model.name, 'fr') || a.variant.localeCompare(b.variant, 'fr') || a.piece.ref.localeCompare(b.piece.ref));
    });
  }, [models, manage, pieceStates, soldSet, statusFilter, tsort]);

  const head = (key: TableSort['key'], label: string, className?: string) => (
    <th scope="col" className={cn('px-3 py-2.5 font-mono text-[11px] font-normal uppercase tracking-[0.08em]', className)} aria-sort={tsort.key === key ? (tsort.dir === 1 ? 'ascending' : 'descending') : undefined}>
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground print:pointer-events-none" onClick={() => setTsort(tsort.key === key ? { key, dir: tsort.dir === 1 ? -1 : 1 } : { key, dir: 1 })}>
        {label}
        {tsort.key === key && <span aria-hidden>{tsort.dir === 1 ? '↑' : '↓'}</span>}
      </button>
    </th>
  );

  if (!rows.length) return <p className="py-16 text-center text-muted-foreground">Aucune pièce.</p>;
  return (
    <div className="border bg-surface">
      <table className="w-full border-collapse text-[14px]">
        <thead style={{ top: stickyTop }} className="sticky z-10 bg-surface text-left text-muted-foreground shadow-[0_1px_0_var(--border)] print:static">
          <tr>
            <th scope="col" className="w-14 px-3 py-2.5 sm:w-16"><span className="sr-only">Photo</span></th>
            {head('model', 'Modèle')}
            {head('ref', 'Réf.', 'hidden sm:table-cell')}
            {head('price', 'Prix', 'text-right')}
            {manage && head('status', 'Statut', 'text-right')}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.piece.ref} className={cn('border-t align-middle transition-colors hover:bg-muted/60 break-inside-avoid', r.sold && 'text-muted-foreground')}>
              <td className="px-3 py-2">
                <button type="button" onClick={() => onOpen(r.model.id)} className="block size-11 overflow-hidden bg-muted sm:size-12" aria-label={`Voir ${r.model.name}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {r.photo && <img src={r.photo} alt="" loading="lazy" className={cn('size-full object-cover', r.sold && 'opacity-50 grayscale')} />}
                </button>
              </td>
              <td className="min-w-0 px-3 py-2">
                <button type="button" onClick={() => onOpen(r.model.id)} className="text-left hover:underline" style={{ textDecorationColor: accent }}>
                  <span className="font-medium text-foreground">{r.model.name}</span>
                  <span className="block text-[12.5px] text-muted-foreground">{[r.variant !== r.model.name ? r.variant : '', r.details].filter(Boolean).join(' · ')}</span>
                </button>
                <span className="block font-mono text-[11.5px] text-muted-foreground sm:hidden">{r.piece.ref}</span>
              </td>
              <td className="hidden px-3 py-2 font-mono text-[12.5px] text-muted-foreground sm:table-cell">{r.piece.ref}</td>
              <td className="px-3 py-2 text-right font-mono whitespace-nowrap">{eur(r.piece.pricePublicCents)}</td>
              {manage && (
                <td className="px-3 py-2 text-right">
                  {r.sold ? <span className="text-[13px] font-medium text-success">Vendue{r.soldAt ? ` le ${short(r.soldAt)}` : ''}</span> : <span className="text-[13px] text-muted-foreground">En boutique</span>}
                  {canDeclare && token && <PortalPieceActions token={token} pieceRef={r.piece.ref} sold={r.sold} canCancel={r.canCancel} />}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ================================================================== fiche produit */

function ProductSheet({ model, payload, accent, mode, soldSet, pieceStates, token, canDeclare, onClose }: {
  model: CatalogModelView | null;
  payload: CatalogPayload;
  accent: string;
  mode: CatalogMode;
  soldSet: Set<string>;
  pieceStates?: Record<string, PieceState>;
  token?: string;
  canDeclare: boolean;
  onClose: () => void;
}) {
  const manage = mode === 'manage';
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => setIndex(0), [model?.id]);
  const go = (i: number) => {
    const el = strip.current;
    if (!el || !model) return;
    const n = Math.max(0, Math.min(model.gallery.length - 1, i));
    el.scrollTo({ left: n * el.clientWidth, behavior: 'smooth' });
  };
  const m = model;
  return (
    <D.Root open={!!m} onOpenChange={(v) => !v && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[oklch(0.2_0.02_25/0.45)] backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 print:hidden" />
        <D.Content
          className={cn(
            'fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface outline-none print:hidden',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-4 data-[state=open]:duration-200',
            'md:inset-auto md:left-1/2 md:top-1/2 md:max-h-[min(90dvh,860px)] md:w-[calc(100vw-3rem)] md:max-w-4xl md:-translate-x-1/2 md:-translate-y-1/2 md:border md:shadow-pop',
          )}
        >
          {m && (
            <>
              <D.Title className="sr-only">{m.name}</D.Title>
              <D.Description className="sr-only">Fiche de {m.name}, {payload.workshop.name}</D.Description>
              <D.Close className="absolute right-3 top-3 z-10 grid size-11 place-items-center bg-surface/90 shadow-sm backdrop-blur hover:bg-muted" aria-label="Fermer">
                <X className="size-5" />
              </D.Close>
              <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid-cols-[1.05fr_1fr]">
                {/* Galerie */}
                <div className="relative bg-muted md:sticky md:top-0 md:self-start">
                  {m.gallery.length ? (
                    <div
                      ref={strip}
                      className="flex aspect-square snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                      onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
                    >
                      {m.gallery.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={src + i} src={src} alt={i ? '' : m.name} className="size-full shrink-0 snap-center object-cover" />
                      ))}
                    </div>
                  ) : (
                    <div className="grid aspect-square place-items-center font-mono text-[12px] uppercase tracking-[0.08em] text-muted-foreground">Photo à venir</div>
                  )}
                  {m.gallery.length > 1 && (
                    <>
                      <button type="button" onClick={() => go(index - 1)} disabled={index === 0} className="absolute left-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center bg-surface/90 disabled:opacity-0 md:grid" aria-label="Photo précédente"><ChevronLeft className="size-5" /></button>
                      <button type="button" onClick={() => go(index + 1)} disabled={index === m.gallery.length - 1} className="absolute right-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center bg-surface/90 disabled:opacity-0 md:grid" aria-label="Photo suivante"><ChevronRight className="size-5" /></button>
                      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
                        {m.gallery.map((_, i) => (
                          <button key={i} type="button" onClick={() => go(i)} aria-label={`Photo ${i + 1}`} className="size-2 rounded-full transition" style={{ background: i === index ? accent : 'rgba(255,255,255,0.85)', boxShadow: '0 0 0 1px rgba(0,0,0,0.08)' }} />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Infos */}
                <div className="p-5 pb-10 sm:p-8">
                  <p className="font-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: accent }}>{[m.collection, categoryLabel(m.category)].filter(Boolean).join(' · ') || payload.workshop.name}</p>
                  <h2 className="display mt-2 pr-10 text-[28px] leading-tight sm:text-[34px]">{m.name}</h2>
                  <p className="mt-2 font-mono text-[18px]">{m.minPriceCents === m.maxPriceCents ? eur(m.minPriceCents) : `de ${eur(m.minPriceCents)} à ${eur(m.maxPriceCents)}`}</p>
                  {m.soldOut && <p className="mt-3 inline-block bg-muted px-2.5 py-1 text-[13px]">Plus disponible chez {payload.shop}. Contactez {payload.workshop.name} : une pièce peut être refaite.</p>}
                  {m.description && <p className="mt-5 text-[15px] leading-relaxed">{m.description}</p>}

                  <h3 className="mt-8 font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Déclinaisons</h3>
                  <ul className="mt-2 divide-y border-y">
                    {m.variants.map((v) => {
                      const details = variantDetails(v);
                      const pieces = manage ? [...v.available, ...v.sold] : v.available;
                      return (
                        <li key={v.id} className="py-3">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="font-medium">{v.label}</p>
                            <p className="shrink-0 font-mono">{eur(v.pricePublicCents)}</p>
                          </div>
                          {(details.length > 0 || v.weightMg) && (
                            <p className="mt-0.5 text-[13px] text-muted-foreground">{[...details, v.weightMg ? `≈ ${(v.weightMg / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} g` : ''].filter(Boolean).join(' · ')}</p>
                          )}
                          <p className="mt-1 text-[12.5px]" style={{ color: v.available.length ? accent : undefined }}>
                            {v.available.length ? `${v.available.length} en boutique` : <span className="text-muted-foreground">Plus disponible</span>}
                          </p>
                          {pieces.length > 0 && (
                            <ul className="mt-2 space-y-1.5">
                              {pieces.map((p) => {
                                const st = pieceStates?.[norm(p.ref)];
                                const sold = st ? st.sold : soldSet.has(norm(p.ref));
                                return (
                                  <li key={p.ref} className="flex items-center justify-between gap-2 bg-muted/60 px-2.5 py-1.5">
                                    <span className="font-mono text-[12.5px]">{p.ref}{p.pricePublicCents !== v.pricePublicCents && <span className="ml-2 text-muted-foreground">{eur(p.pricePublicCents)}</span>}</span>
                                    {manage && (
                                      <span className="flex items-center gap-2 text-right">
                                        {sold ? <span className="text-[12.5px] font-medium text-success">Vendue{st?.at ? ` le ${short(st.at)}` : ''}</span> : <span className="text-[12.5px] text-muted-foreground">En boutique</span>}
                                        {canDeclare && token && <PortalPieceActions token={token} pieceRef={p.ref} sold={sold} canCancel={!!st?.canCancel} />}
                                      </span>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-8 text-[12.5px] text-muted-foreground">Pièce faite main par {payload.workshop.name}{payload.workshop.city ? `, ${payload.workshop.city}` : ''}. Disponible chez {payload.shop}.</p>
                </div>
              </div>
            </>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/* ================================================================== pied OrfèSync et encadrés */

function OrfeMark({ className }: { className?: string }) {
  return <span aria-hidden className={cn('inline-block size-3.5 rounded-full border-2 border-primary align-[-2px]', className)} />;
}

function Footer({ payload, mode, links, accent }: { payload: CatalogPayload; mode: CatalogMode; links?: CatalogViewProps['links']; accent: string }) {
  const home = links?.home ?? 'https://orfesync.fr';
  const shops = links?.shops ?? 'https://orfesync.fr/boutiques';
  const signup = links?.signup ?? 'https://orfesync.fr';
  const mail = `mailto:?subject=${encodeURIComponent('Un catalogue de dépôt comme celui-ci ?')}&body=${encodeURIComponent(
    `Bonjour,\n\nUne créatrice avec qui nous travaillons nous envoie ses pièces en dépôt sous forme de catalogue en ligne, avec photos, déclinaisons et prix, et nous indiquons ses ventes d’un geste.\n\nC’est fait avec OrfèSync, le logiciel des créatrices et créateurs de bijoux : ${signup}\n\nSi vous pouviez faire de même, ce serait plus simple pour nous.\n\nBien à vous`,
  )}`;
  return (
    <footer className="mt-16 print:mt-8">
      <div className="grid gap-4 print:hidden md:grid-cols-2">
        <aside className="border bg-surface p-5 sm:p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Vous êtes boutique ?</p>
          <p className="mt-2 text-[16px] font-medium leading-snug">Vos autres créateurs peuvent vous envoyer le même catalogue.</p>
          <p className="mt-1.5 text-[14px] text-muted-foreground">Leurs pièces en photos, leurs déclinaisons, leurs prix, et les ventes indiquées d’un geste. Plus de tableau à remplir.</p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[13.5px]">
            <a href={mail} className="inline-flex min-h-10 items-center font-medium hover:underline" style={{ color: accent }}>Le leur recommander →</a>
            <a href={shops} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center text-muted-foreground hover:text-foreground hover:underline">Ce que ça change pour une boutique</a>
          </div>
        </aside>
        {mode !== 'manage' && (
          <aside className="border bg-surface p-5 sm:p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">Vous créez des bijoux ?</p>
            <p className="mt-2 text-[16px] font-medium leading-snug">Ce catalogue s’est fait tout seul, depuis le stock de {payload.workshop.name}.</p>
            <p className="mt-1.5 text-[14px] text-muted-foreground">Matière, fabrication, dépôts, salons, livre de police : tout l’atelier au même endroit, pour 9 € par mois.</p>
            <a href={signup} target="_blank" rel="noopener" className="mt-4 inline-flex min-h-10 items-center bg-primary px-4 text-[13.5px] font-medium text-primary-foreground hover:bg-primary-strong">Essayer OrfèSync gratuitement</a>
          </aside>
        )}
      </div>
      <p className="mt-10 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-t pt-6 text-center text-[12.5px] text-muted-foreground">
        {mode === 'manage' && <span>Lien privé réservé à {payload.shop} · </span>}
        <span>Catalogue propulsé par</span>
        <a href={home} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 font-mono font-medium text-primary hover:underline">
          <OrfeMark /> OrfèSync
        </a>
      </p>
    </footer>
  );
}

/* ================================================================== fiche d'accès (impression, gestion) */

function AccessSheet({ payload, manageUrl, accent }: { payload: CatalogPayload; manageUrl: string; accent: string }) {
  return (
    <section className="hidden print:block">
      <div className="mx-auto max-w-[170mm] pt-[10mm]">
        <div className="flex items-center gap-4">
          <Mark payload={payload} accent={accent} size={48} />
          <p className="display text-[22px]">{payload.workshop.name}</p>
        </div>
        <p className="mt-10 font-mono text-[11px] uppercase tracking-[0.1em]" style={{ color: accent }}>Document interne · ne pas afficher en boutique</p>
        <h1 className="display mt-2 text-[34px] leading-tight">Dépôt n° {payload.number}<br />chez {payload.shop}</h1>
        <p className="mt-2 text-[14px]">Du {day(payload.startDate)} au {day(payload.dueDate)}</p>
        <div className="mt-10 flex items-start gap-10">
          <div className="border p-3"><QrCode value={manageUrl} size={180} /></div>
          <ol className="mt-1 list-decimal space-y-3 pl-5 text-[15px] leading-snug">
            <li>Scannez ce QR code avec le téléphone de la boutique.</li>
            <li>Une pièce vendue ? Touchez <strong>« Vendue »</strong> : {payload.workshop.name} est prévenu(e).</li>
            <li>Une erreur ? Touchez « Annuler » dans les {payload.cancelHours} h.</li>
          </ol>
        </div>
        <p className="mt-8 break-all font-mono text-[11px] text-muted-foreground">{manageUrl}</p>
        <p className="mt-10 border-t pt-4 text-[12px] text-muted-foreground">Ce lien est personnel : il permet d’indiquer les ventes du dépôt. Rangez cette fiche près de la caisse ou dans le classeur des dépôts. Le catalogue à montrer aux clients est un autre lien, sans action possible.</p>
        <p className="mt-6 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">Propulsé par <OrfeMark className="size-3" /> <span className="font-mono font-medium text-primary">OrfèSync</span></p>
      </div>
    </section>
  );
}

/* ================================================================== CSV */

function downloadCsv(payload: CatalogPayload, soldSet: Set<string>, states?: Record<string, PieceState>) {
  const models = new Map(payload.models.map((m) => [m.id, m]));
  const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [['Réf.', 'Modèle', 'Déclinaison', 'Prix public (€)', 'Statut', 'Vendue le'].join(';')];
  for (const p of payload.pieces) {
    const m = p.modelId ? models.get(p.modelId) : undefined;
    const v = m?.variants.find((x) => x.id === p.variantId);
    const st = states?.[norm(p.ref)];
    const sold = st ? st.sold : soldSet.has(norm(p.ref));
    lines.push([p.ref, m?.name ?? p.label, v?.label ?? '', (p.pricePublicCents / 100).toFixed(2).replace('.', ','), sold ? 'Vendue' : 'En boutique', st?.at ? st.at.slice(0, 10) : ''].map(cell).join(';'));
  }
  const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `depot-${payload.number}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

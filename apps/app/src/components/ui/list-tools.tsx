'use client';
/**
 * Outils communs des listes (docs/13_ERGONOMIE.md §2 et §5) : « Trier par », pied de liste avec les totaux de la vue,
 * retour à la liste qui garde ses filtres (la liste appelle `useRememberList('/achats')`, la fiche affiche
 * `<BackToList path="/achats" label="Achats" />`).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpDown, SlidersHorizontal } from 'lucide-react';
import { Select } from './input';
import { rememberedListHref } from '@/lib/url-state';
import { cn } from '@/lib/utils';

export { useRememberList, useSetUrlParams } from '@/lib/url-state';

export function BackToList({ path, href, label, className }: { path?: string; /** alias de `path` */ href?: string; label: string; className?: string }) {
  const base = path ?? href ?? '/';
  const [to, setTo] = useState(base);
  useEffect(() => setTo(rememberedListHref(base)), [base]);
  return (
    <Link href={to} className={cn('no-print inline-flex min-h-8 items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground pointer-coarse:min-h-11', className)}>
      <ArrowLeft className="size-3.5" /> {label}
    </Link>
  );
}

/** « Trier par » compact, à droite de la barre de filtres. */
export function SortSelect<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground">
      <ArrowUpDown className="size-3.5" /><span className="sr-only sm:not-sr-only">Trier par</span>
      <Select aria-label="Trier par" searchable={false} className="h-9 w-auto text-[13px] pointer-coarse:h-11" value={value} onValueChange={(v) => onChange(v as T)} options={options.map(([k, l]) => ({ value: k, label: l }))} />
    </div>
  );
}

/** Pied de liste : nombre de résultats et totaux utiles de la vue filtrée. */
export function ListFooter({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t bg-muted/30 px-4 py-2.5 text-[12.5px] text-muted-foreground">{children}</div>;
}

/**
 * Téléphone : bouton « Filtres » à côté de la recherche ; les sélecteurs (catégorie, emplacement, tri…) ne prennent
 * de la place qu'une fois ouverts (docs/13_ERGONOMIE.md §10). iPad et ordinateur : bouton masqué, filtres toujours là.
 *   const f = usePhoneFilters(nbActifs);
 *   <FiltersButton {...f} />   …   <div className={cn('…', f.hiddenClass)}>sélecteurs</div>
 */
export function usePhoneFilters(active: number) {
  const [open, setOpen] = useState(active > 0);
  // Un filtre posé ailleurs (lien, retour à la liste) : on montre les sélecteurs
  useEffect(() => { if (active > 0) setOpen(true); }, [active]);
  return { open, active, toggle: () => setOpen((o) => !o), hiddenClass: open ? '' : 'max-sm:hidden' };
}

export function FiltersButton({ open, active, toggle }: { open: boolean; active: number; toggle: () => void }) {
  return (
    <button type="button" onClick={toggle} aria-expanded={open} aria-label={active ? `Filtres (${active} actif${active > 1 ? 's' : ''})` : 'Filtres'}
      className={cn('relative grid size-11 shrink-0 place-items-center border bg-surface text-muted-foreground sm:hidden', (open || active > 0) && 'border-primary bg-primary-soft text-primary-strong')}>
      <SlidersHorizontal className="size-4.5" />
      {active > 0 && <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-primary text-[11px] font-medium text-primary-foreground">{active}</span>}
    </button>
  );
}

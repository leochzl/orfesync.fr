'use client';
/**
 * Outils communs des listes (docs/13_ERGONOMIE.md §2 et §5) : « Trier par », pied de liste avec les totaux de la vue,
 * retour à la liste qui garde ses filtres (la liste appelle `useRememberList('/achats')`, la fiche affiche
 * `<BackToList path="/achats" label="Achats" />`).
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpDown } from 'lucide-react';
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

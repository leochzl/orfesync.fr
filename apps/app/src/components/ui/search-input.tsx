'use client';
/**
 * Champ de recherche de liste, un seul style (docs/13_ERGONOMIE.md §2) : loupe, croix pour vider, Échap vide,
 * « / » met le curseur dedans depuis n'importe où sur la page (hors champ de saisie), comme ⌘K pour l'app entière.
 * Recherche sans accents ni casse : utiliser `matches(texte, q)`.
 */
import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from './input';
import { cn } from '@/lib/utils';

export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
/** Tous les mots de `q` sont dans `text` (ordre libre, sans accents). */
export function matches(text: string, q: string): boolean {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const t = normalize(text);
  return words.every((w) => t.includes(w));
}

export function SearchInput({ value, onChange, placeholder = 'Rechercher…', className, slash = true, autoFocus }: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  /** Raccourci « / » (un seul champ par page). */
  slash?: boolean;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!slash) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [slash]);
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={ref}
        type="search"
        enterKeyHint="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.preventDefault(); e.stopPropagation(); onChange(''); } }}
        placeholder={placeholder}
        aria-label={placeholder.replace(/…$/, '')}
        className="pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button type="button" aria-label="Effacer la recherche" onClick={() => { onChange(''); ref.current?.focus(); }} className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center text-muted-foreground hover:text-foreground pointer-coarse:size-10">
          <X className="size-4" />
        </button>
      ) : slash ? (
        <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 border px-1.5 font-mono text-[11px] text-muted-foreground lg:block pointer-coarse:hidden">/</kbd>
      ) : null}
    </div>
  );
}

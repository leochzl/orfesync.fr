'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';

export interface HelpItem { slug: string; title: string; summary: string; keywords: string[]; category: string }
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Recherche instantanée dans les guides (titres, résumés, mots-clés). */
export function HelpSearch({ items }: { items: HelpItem[] }) {
  const [q, setQ] = useState('');
  const res = useMemo(() => {
    const words = norm(q).split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) return [];
    return items.filter((i) => { const h = norm(`${i.title} ${i.summary} ${i.keywords.join(' ')}`); return words.every((w) => h.includes(w)); }).slice(0, 10);
  }, [q, items]);
  return (
    <div className="relative">
      <input
        type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher dans l’aide"
        placeholder="Que voulez-vous faire ? (fonte, livre de police, dépôt…)"
        className="h-14 w-full border border-ink/15 bg-white px-5 text-[16px] outline-none transition-colors placeholder:text-muted focus:border-garnet-600"
      />
      {q.trim() && (
        <div className="mt-2 border border-ink/10 bg-white">
          {res.length ? res.map((r) => (
            <Link key={r.slug} href={`/aide/${r.slug}`} className="block border-b border-dashed border-garnet-400/50 px-5 py-3.5 last:border-0 hover:bg-garnet-50">
              <span className="block font-medium">{r.title}</span><span className="block text-[14px] text-muted">{r.summary}</span>
            </Link>
          )) : <p className="px-5 py-4 text-[15px] text-muted">Aucun guide ne correspond. Dans l’app, le menu « Aide » vous permet de nous écrire directement.</p>}
        </div>
      )}
    </div>
  );
}

import Link from 'next/link';
import { ArrowUpRight } from '@/components/icons';
import { type Article, articlesIn, frDate, usedCategories } from '@/content';
import { type Crumb, ID, JsonLd, abs, breadcrumbLd } from '@/seo';
import { cn } from '@/lib';

/** Fil d'Ariane visible + BreadcrumbList JSON-LD (Accueil ajouté automatiquement). */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const all: Crumb[] = [{ name: 'Accueil', path: '/' }, ...items];
  return (
    <>
      <JsonLd data={breadcrumbLd(items)} />
      <nav aria-label="Fil d’Ariane" className={cn('font-mono text-[12px] text-muted', className)}>
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {all.map((c, i) => (
            <li key={i} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden className="text-garnet-400">/</span>}
              {c.path && i < all.length - 1
                ? <Link href={c.path} className="hover:text-ink">{c.name}</Link>
                : <span aria-current="page" className="line-clamp-1 text-ink/80">{c.name}</span>}
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
}

/** Filtres par catégorie (liens indexables, sans JS). */
export function CategoryNav({ current }: { current?: string }) {
  const chip = (on: boolean) => cn('inline-flex h-9 items-center gap-2 border px-3.5 font-mono text-[12.5px] transition-colors', on ? 'border-garnet-800/40 bg-garnet-600 text-white' : 'border-line bg-white text-ink/75 hover:border-garnet-400 hover:text-ink');
  return (
    <nav aria-label="Catégories des ressources" className="wrap mb-10 flex flex-wrap gap-2">
      <Link href="/ressources" className={chip(!current)} aria-current={!current ? 'page' : undefined}>Tout</Link>
      {usedCategories().map((c) => (
        <Link key={c.slug} href={`/ressources/categorie/${c.slug}`} className={chip(current === c.slug)} aria-current={current === c.slug ? 'page' : undefined}>
          {c.name}<span className={current === c.slug ? 'text-white/70' : 'text-muted'}>{articlesIn(c).length}</span>
        </Link>
      ))}
    </nav>
  );
}

/** Pagination en liens simples (/ressources, /ressources/page/2, …). */
export function Pagination({ page, total }: { page: number; total: number }) {
  if (total <= 1) return null;
  const href = (p: number) => (p === 1 ? '/ressources' : `/ressources/page/${p}`);
  const box = 'grid h-11 min-w-11 place-items-center border px-3 font-mono text-[13px] transition-colors';
  return (
    <nav aria-label="Pagination" className="wrap mt-12 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && <Link href={href(page - 1)} rel="prev" className={cn(box, 'border-line bg-white hover:border-garnet-400')}>← Précédent</Link>}
      {Array.from({ length: total }, (_, i) => i + 1).map((p) => (
        <Link key={p} href={href(p)} aria-current={p === page ? 'page' : undefined} className={cn(box, p === page ? 'border-garnet-800/40 bg-garnet-600 text-white' : 'border-line bg-white hover:border-garnet-400')}>{p}</Link>
      ))}
      {page < total && <Link href={href(page + 1)} rel="next" className={cn(box, 'border-line bg-white hover:border-garnet-400')}>Suivant →</Link>}
    </nav>
  );
}

/** Grille de cartes. `feature` : la première carte est mise en avant (grenat, même taille que les autres). */
export function ArticleGrid({ articles, feature }: { articles: Article[]; feature?: boolean }) {
  return (
    <section className="wrap grid border-t border-r border-line md:grid-cols-2 lg:grid-cols-3">
      {articles.map((a, i) => {
        const big = feature && i === 0;
        return (
          <Link key={a.slug} href={`/ressources/${a.slug}`}
            className={cn('group grain flex min-h-[340px] flex-col border-l border-b p-8 transition-colors duration-500', big ? 'border-garnet-800/40 bg-garnet-600 text-white hover:bg-garnet-800' : 'border-line bg-white hover:bg-garnet-50')}>
            <span className={cn('hand text-[20px]', big ? 'text-white/80' : 'text-garnet-600')}>{a.category.name}</span>
            <h2 className="mt-4 text-[21px] font-medium leading-snug tracking-tight">{a.title}</h2>
            <p className={cn('mt-3 flex-1 text-[14.5px] leading-relaxed', big ? 'text-white/75' : 'text-ink/60')}>{a.description}</p>
            <span className={cn('mt-8 flex items-center justify-between gap-4 border-t border-dashed pt-4 font-mono text-[12px]', big ? 'border-white/30 text-white/70' : 'border-garnet-400/60 text-muted')}>
              <time dateTime={a.updated}>{frDate(a.updated)} · {a.readingMinutes} min</time>
              <ArrowUpRight className="size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </span>
          </Link>
        );
      })}
    </section>
  );
}

/** Liste schema.org des articles affichés (CollectionPage). */
export const collectionLd = (path: string, name: string, description: string, articles: Article[]) => ({
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name, description, inLanguage: 'fr-FR',
  url: abs(path), isPartOf: { '@id': ID.site },
  mainEntity: {
    '@type': 'ItemList',
    itemListElement: articles.map((a, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/ressources/${a.slug}`), name: a.title })),
  },
});

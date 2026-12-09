import { Marked } from 'marked';
import { ARTICLES } from './articles';
import { CATEGORIES } from './categories';
import { injectDiagrams } from './diagrams';
import type { HelpArticle, HelpCategoryId } from './types';

export type { HelpArticle, HelpCategory, HelpCategoryId, ChangelogEntry } from './types';
export { CATEGORIES } from './categories';
export { CHANGELOG } from './changelog';
export { DIAGRAMS } from './diagrams';

const byCategory = (a: HelpArticle, b: HelpArticle) =>
  CATEGORIES.findIndex((c) => c.id === a.category) - CATEGORIES.findIndex((c) => c.id === b.category) || a.order - b.order || a.title.localeCompare(b.title, 'fr');

/** Tous les articles, triés par catégorie puis par ordre. */
export const allArticles = (): HelpArticle[] => [...ARTICLES].sort(byCategory);
export const getArticle = (slug: string) => ARTICLES.find((a) => a.slug === slug);
export const articlesIn = (category: HelpCategoryId) => allArticles().filter((a) => a.category === category);
export const getCategory = (id: HelpCategoryId) => CATEGORIES.find((c) => c.id === id)!;

/**
 * Articles proposés par le bouton « ? » d'un écran : ceux dont un préfixe d'écran correspond au chemin.
 * Le préfixe le plus long l'emporte (un article « /compta/releve » passe avant un article « /compta »).
 */
export function articlesForPath(path: string, limit = 6): HelpArticle[] {
  const score = (a: HelpArticle) => Math.max(-1, ...a.screens.filter((s) => path === s || path.startsWith(s + '/') || (s !== '/' && path.startsWith(s + '?'))).map((s) => s.length));
  return ARTICLES.map((a) => ({ a, s: score(a) }))
    .filter((x) => x.s >= 0)
    .sort((x, y) => y.s - x.s || byCategory(x.a, y.a))
    .slice(0, limit)
    .map((x) => x.a);
}

export const normalize = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Recherche plein texte simple : chaque mot doit apparaître ; titre et mots-clés pèsent plus que le corps. */
export function searchArticles(query: string, limit = 20): HelpArticle[] {
  const words = normalize(query).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  return ARTICLES.map((a) => {
    const head = normalize(`${a.title} ${a.keywords.join(' ')} ${a.summary}`);
    const body = normalize(a.body);
    let s = 0;
    for (const w of words) {
      if (head.includes(w)) s += 3;
      else if (body.includes(w)) s += 1;
      else return { a, s: 0 };
    }
    return { a, s };
  })
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s || byCategory(x.a, y.a))
    .slice(0, limit)
    .map((x) => x.a);
}

/** Articles voisins dans la même catégorie (pour « Article suivant »). */
export function neighbours(slug: string) {
  const a = getArticle(slug);
  if (!a) return { prev: undefined, next: undefined };
  const list = articlesIn(a.category);
  const i = list.findIndex((x) => x.slug === slug);
  return { prev: list[i - 1], next: list[i + 1] };
}

const CALLOUT = /^<p><strong>(Astuce|Important|Bon à savoir|Attention)<\/strong>\s*[—–-]?\s*/;
const CALLOUT_TONE: Record<string, string> = { Astuce: 'tip', 'Bon à savoir': 'info', Important: 'warning', Attention: 'warning' };

/**
 * Markdown → HTML (contenu rédigé par l'équipe, donc de confiance).
 * - `aide:slug` devient un lien vers l'article selon l'app (`articleHref`) ;
 * - `> **Astuce** — …` devient un encadré `<aside class="help-callout" data-tone="tip">` ;
 * - une ligne `::schema[id]` devient le schéma correspondant (`diagrams.ts`).
 */
export function renderArticle(markdown: string, articleHref: (slug: string) => string): string {
  const md = new Marked({ gfm: true, breaks: false });
  md.use({
    renderer: {
      link({ href, tokens }) {
        const text = this.parser.parseInline(tokens);
        if (href.startsWith('aide:')) return `<a href="${articleHref(href.slice(5))}" data-help-link="${href.slice(5)}">${text}</a>`;
        const external = /^https?:\/\//.test(href);
        return `<a href="${href}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${text}</a>`;
      },
      blockquote({ tokens }) {
        const inner = this.parser.parse(tokens);
        const m = inner.match(CALLOUT);
        if (!m) return `<blockquote>${inner}</blockquote>`;
        return `<aside class="help-callout" data-tone="${CALLOUT_TONE[m[1]!]}"><p class="help-callout-title">${m[1]}</p><p>${inner.replace(CALLOUT, '')}</aside>`;
      },
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const id = normalize(text.replace(/<[^>]+>/g, '').replace(/&[#a-z0-9]+;/gi, ' ')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return `<h${depth} id="${id}">${text}</h${depth}>`;
      },
    },
  });
  return injectDiagrams(md.parse(markdown, { async: false }) as string);
}

/** Titres `##` d'un article (sommaire). */
export const tableOfContents = (markdown: string) =>
  [...markdown.matchAll(/^##\s+(.+)$/gm)].map((m) => {
    const text = m[1]!.replace(/[*_`]/g, '').trim();
    return { text, id: normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') };
  });

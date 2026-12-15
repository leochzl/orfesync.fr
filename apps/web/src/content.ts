import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { RESSOURCES } from './generated/ressources';

export interface Category { slug: string; name: string; description: string }

/** Catégories des ressources (l'ordre = ordre d'affichage). `name` = valeur de `category:` dans l'en-tête Markdown. */
export const CATEGORIES: Category[] = [
  { slug: 'metaux-precieux', name: 'Métaux précieux', description: 'Livre de police, poinçon de maître, bureau de garantie, achat d’or aux particuliers, cours de l’or et de l’argent : des repères pour travailler les métaux précieux.' },
  { slug: 'prix-fabrication', name: 'Prix & fabrication', description: 'Calcul du prix de vente d’un bijou, stock de matière, fonte et récupération des chutes : chiffrer et organiser la fabrication.' },
  { slug: 'vendre-ses-bijoux', name: 'Vendre ses bijoux', description: 'Dépôt-vente en boutique, salons et marchés de créateurs, photos, vente en ligne : vendre ses bijoux sans perdre le fil de son stock.' },
  { slug: 'gestion-statut', name: 'Gestion & statut', description: 'Micro-entreprise, factures, assurance du stock : la partie administrative d’un atelier de bijoux, avec les points à faire vérifier.' },
];
const FALLBACK = CATEGORIES[0]!;
export const categoryBySlug = (slug: string) => CATEGORIES.find((c) => c.slug === slug);
export const categoryByName = (name: string) => CATEGORIES.find((c) => c.name === name) ?? FALLBACK;

export interface Faq { q: string; a: string }
export interface Heading { id: string; text: string }
export interface Article {
  slug: string; title: string; description: string;
  /** Date de première publication (AAAA-MM-JJ). */
  date: string;
  /** Date de dernière mise à jour (AAAA-MM-JJ). */
  updated: string;
  category: Category; keywords: string[]; readingMinutes: number; words: number;
  html: string; toc: Heading[]; faq: Faq[];
  /** Corps Markdown brut (pour /llms-full.txt). */
  markdown: string;
}

export const PER_PAGE = 12;
export const RESOURCES_TITLE = 'Ressources pour créatrices et créateurs de bijoux';
export const RESOURCES_DESCRIPTION = 'Guides pratiques pour bijoutiers et créateurs de bijoux : livre de police, poinçon de maître, prix de vente d’un bijou, stock de matière, dépôt-vente, salons, vente en ligne, micro-entreprise.';
const DIR = path.join(process.cwd(), 'content', 'ressources');

/** « Écrans & langage ! » → « ecrans-langage » */
export const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const stripTags = (h: string) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').trim();
const plain = (md: string) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();

/** Section « ## Questions fréquentes » : chaque « ### Question ? » suivie de sa réponse. */
function extractFaq(body: string): Faq[] {
  const m = body.match(/^## Questions fréquentes\s*\n([\s\S]*?)(?=^## |\s*$(?![\s\S]))/m);
  if (!m) return [];
  return m[1]!.split(/^### /m).slice(1).map((block) => {
    const [q, ...rest] = block.split('\n');
    return { q: plain(q!), a: plain(rest.join(' ')) };
  }).filter((f) => f.q && f.a);
}

/** Ancres sur les H2 (sommaire), liens externes ouverts dans un nouvel onglet. */
function enhance(html: string) {
  const toc: Heading[] = [];
  const used = new Set<string>();
  const out = html
    .replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner: string) => {
      const text = stripTags(inner);
      let id = slugify(text) || 'section';
      while (used.has(id)) id += '-2';
      used.add(id);
      toc.push({ id, text });
      return `<h2 id="${id}">${inner}</h2>`;
    })
    .replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')
    .replace(/<table>/g, '<div class="table-scroll"><table>').replace(/<\/table>/g, '</table></div>');
  return { html: out, toc };
}

/** Articles en Markdown avec en-tête « clé: valeur » entre deux lignes '---'. */
function parse([file, source]: [string, string]): Article {
  const raw = source.replace(/\r\n/g, '\n');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`En-tête manquant : ${file}`);
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split('\n')) { const i = line.indexOf(':'); if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  if (!meta.title || !meta.description || !meta.date) throw new Error(`En-tête incomplet (title, description, date) : ${file}`);
  const body = m[2]!;
  const words = body.split(/\s+/).filter(Boolean).length;
  const { html, toc } = enhance(marked.parse(body, { async: false }) as string);
  return {
    slug: file.replace(/\.md$/, ''), title: meta.title, description: meta.description,
    date: meta.date, updated: meta.updated && meta.updated > meta.date ? meta.updated : meta.date,
    category: categoryByName(meta.category ?? ''),
    keywords: (meta.keywords ?? '').split(',').map((k) => k.trim()).filter(Boolean),
    readingMinutes: Math.max(2, Math.round(words / 220)), words, html, toc, faq: extractFaq(body), markdown: body.trim(),
  };
}

/**
 * Sources Markdown : en dev, lues sur disque (édition à chaud) ; en production, embarquées au build
 * par scripts/gen-content.mjs (Cloudflare Workers n'a pas de système de fichiers).
 */
const sources = (): [string, string][] =>
  process.env.NODE_ENV === 'development'
    ? fs.readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => [f, fs.readFileSync(path.join(DIR, f), 'utf8')])
    : Object.entries(RESSOURCES);

let cache: Article[] | undefined;
/** Tous les fichiers, y compris les articles programmés (date future). */
function everyArticle(): Article[] {
  cache ??= sources().map(parse).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
  return cache;
}

/** Date du jour à Paris (AAAA-MM-JJ). */
export const todayParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());

/**
 * Publication programmée : un article dont la `date` est future n'existe pas encore pour le public
 * (pages, sitemap, llms.txt). Le site étant statique, un rebuild quotidien le publie le jour J.
 * En dev (ou avec SHOW_SCHEDULED=1), les articles programmés restent visibles pour relecture.
 */
export const showScheduled = () => process.env.NODE_ENV === 'development' || process.env.SHOW_SCHEDULED === '1';
export const isScheduled = (a: Article) => a.date > todayParis();

/** Articles publiés, du plus récent au plus ancien (date de publication). */
export function allArticles(): Article[] {
  const all = everyArticle();
  return showScheduled() ? all : all.filter((a) => !isScheduled(a));
}
/** File d'attente éditoriale (articles programmés), du plus proche au plus lointain. */
export const scheduledArticles = () => everyArticle().filter(isScheduled).reverse();
export const getArticle = (slug: string) => allArticles().find((a) => a.slug === slug);
export const articlesIn = (cat: Category) => allArticles().filter((a) => a.category.slug === cat.slug);
export const usedCategories = () => CATEGORIES.filter((c) => articlesIn(c).length > 0);

export const pageCount = () => Math.max(1, Math.ceil(allArticles().length / PER_PAGE));
export const articlesPage = (page: number) => allArticles().slice((page - 1) * PER_PAGE, page * PER_PAGE);

/** Article précédent (plus ancien) et suivant (plus récent) dans l'ordre chronologique. */
export function neighbours(slug: string) {
  const list = allArticles();
  const i = list.findIndex((a) => a.slug === slug);
  return { older: list[i + 1], newer: i > 0 ? list[i - 1] : undefined };
}

/** Articles liés : même catégorie d'abord, puis mots-clés communs, puis les plus récents. */
export function related(a: Article, n = 3): Article[] {
  const kw = new Set(a.keywords.flatMap((k) => k.toLowerCase().split(/\s+/)).filter((w) => w.length > 4));
  return allArticles().filter((x) => x.slug !== a.slug)
    .map((x) => ({ x, s: (x.category.slug === a.category.slug ? 10 : 0) + x.keywords.flatMap((k) => k.toLowerCase().split(/\s+/)).filter((w) => kw.has(w)).length }))
    .sort((p, q) => q.s - p.s || q.x.date.localeCompare(p.x.date)).slice(0, n).map((p) => p.x);
}

export const lastUpdate = () => allArticles().reduce((m, a) => (a.updated > m ? a.updated : m), '2026-01-01');
export const frDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

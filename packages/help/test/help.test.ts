import { describe, expect, it } from 'vitest';
import { CATEGORIES, CHANGELOG, DIAGRAMS, allArticles, articlesForPath, getArticle, renderArticle, searchArticles, tableOfContents } from '../src';

const articles = allArticles();

describe('centre d’aide', () => {
  it('a des articles aux slugs uniques et bien formés', () => {
    expect(articles.length).toBeGreaterThanOrEqual(40);
    const slugs = articles.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it('range chaque article dans une catégorie connue, avec des écrans valides', () => {
    const ids = new Set(CATEGORIES.map((c) => c.id));
    for (const a of articles) {
      expect(ids.has(a.category), a.slug).toBe(true);
      for (const s of a.screens) expect(s.startsWith('/'), `${a.slug} → ${s}`).toBe(true);
      expect(a.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.body.length, a.slug).toBeGreaterThan(400);
    }
  });

  it('ne contient que des liens aide: vers des articles existants', () => {
    for (const a of articles) for (const m of a.body.matchAll(/\]\(aide:([^)\s]+)\)/g)) expect(getArticle(m[1]!), `${a.slug} → ${m[1]}`).toBeDefined();
    for (const e of CHANGELOG) if (e.article) expect(getArticle(e.article)).toBeDefined();
  });

  it('respecte les règles éditoriales (pas de titre de niveau 1, pas de recommandation de se passer du comptable)', () => {
    for (const a of articles) {
      expect(/^#\s/m.test(a.body), a.slug).toBe(false);
      expect(/sans (expert-)?comptable|plus besoin d.un comptable/i.test(a.body), a.slug).toBe(false);
    }
  });

  it('rend le Markdown : liens d’aide, encadrés, ancres du sommaire', () => {
    const html = renderArticle("## Étape d’abord\n\nVoir [la fonte](aide:x).\n\n> **Astuce** — Pesez les chutes.", (s) => `/aide/lire?a=${s}`);
    expect(html).toContain('href="/aide/lire?a=x"');
    expect(html).toContain('class="help-callout" data-tone="tip"');
    const [h] = tableOfContents('## Étape d’abord');
    expect(html).toContain(`id="${h!.id}"`);
  });

  it('insère les schémas et n’en référence aucun inexistant', () => {
    expect(renderArticle('::schema[vie-d-une-piece]', (s) => s)).toContain('class="help-flow"');
    expect(renderArticle('::schema[inconnu]', (s) => s)).not.toContain('schema');
    for (const a of articles) for (const m of a.body.matchAll(/^::schema\[([a-z0-9-]+)\]$/gm)) expect(DIAGRAMS[m[1]!], `${a.slug} → ${m[1]}`).toBeDefined();
  });

  it('propose les guides de l’écran affiché et trouve par mots-clés', () => {
    expect(articlesForPath('/compta/releve').length).toBeGreaterThan(0);
    expect(articlesForPath('/fontes?id=12')[0]?.slug).toBe('faire-une-fonte');
    expect(searchArticles('perte au feu').length).toBeGreaterThan(0);
    expect(searchArticles('livre de police').map((a) => a.slug)).toContain('livre-de-police');
    expect(searchArticles('releve bancaire').length).toBeGreaterThan(0);
  });

  it('couvre les trois schémas et ne mentionne jamais « conforme »', () => {
    for (const id of ['ou-sont-les-donnees', 'vie-d-une-piece', 'cycle-depot']) expect(DIAGRAMS[id], id).toBeDefined();
    for (const a of articles) expect(/conforme/i.test(a.body), a.slug).toBe(false);
  });
});

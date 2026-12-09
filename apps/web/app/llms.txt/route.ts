import { articlesIn, usedCategories } from '@/content';
import { llmsHeader, textResponse } from '@/llms';
import { abs } from '@/seo';

export const dynamic = 'force-static';

/** /llms.txt : résumé du site pour les assistants IA (format llmstxt.org). Texte intégral : /llms-full.txt. */
export function GET() {
  return textResponse([
    ...llmsHeader(),
    ...usedCategories().flatMap((c) => [`## ${c.name}`, ...articlesIn(c).map((a) => `- [${a.title}](${abs(`/blog/${a.slug}`)}): ${a.description}`), '']),
    '## Optional',
    `- [Texte intégral du blog](${abs('/llms-full.txt')}): tous les articles en Markdown, en un seul fichier`,
    '',
  ]);
}

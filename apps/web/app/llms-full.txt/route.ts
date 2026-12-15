import { articlesIn, frDate, usedCategories } from '@/content';
import { llmsHeader, textResponse } from '@/llms';
import { abs } from '@/seo';

export const dynamic = 'force-static';

/** /llms-full.txt : /llms.txt + le texte intégral de chaque article publié. */
export function GET() {
  return textResponse([
    ...llmsHeader(),
    ...usedCategories().flatMap((c) => articlesIn(c).flatMap((a) => [
      '---', '',
      `# ${a.title}`, '',
      `Source : ${abs(`/ressources/${a.slug}`)} · Catégorie : ${c.name} · Mis à jour le ${frDate(a.updated)}`, '',
      `> ${a.description}`, '',
      a.markdown, '',
    ])),
  ]);
}

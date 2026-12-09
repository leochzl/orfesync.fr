import { renderArticle, type HelpArticle } from '@orfesync/help';
import { APP_URL } from '@/lib';

/** HTML d'un article d'aide pour le site : `aide:` → /aide/slug ; liens vers un écran de l'app → app.orfesync.fr. */
export function helpHtml(a: HelpArticle) {
  return renderArticle(a.body, (slug) => `/aide/${slug}`)
    .replace(/href="\/(?!aide\/)([^"]*)"/g, `href="${APP_URL}/$1" target="_blank" rel="noopener"`)
    .replace(/<table>/g, '<div class="table-scroll"><table>')
    .replace(/<\/table>/g, '</table></div>');
}

export const HELP_TITLE = 'Centre d’aide OrfèSync';
export const HELP_DESCRIPTION = 'Guides pas à pas pour utiliser OrfèSync : premiers pas, données, achats et fontes, fabrication, étiquettes, dépôts en boutique, salons, factures, livre de police.';

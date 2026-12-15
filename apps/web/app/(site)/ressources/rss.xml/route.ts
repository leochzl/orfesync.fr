import { RESOURCES_DESCRIPTION, RESOURCES_TITLE, allArticles, lastUpdate } from '@/content';
import { SITE_NAME, abs } from '@/seo';

export const dynamic = 'force-static';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rfc822 = (d: string) => new Date(`${d}T08:00:00+01:00`).toUTCString();

/** Flux RSS 2.0 des ressources (contenu complet). */
export function GET() {
  const items = allArticles().map((a) => {
    const url = abs(`/ressources/${a.slug}`);
    return `<item><title>${esc(a.title)}</title><link>${url}</link><guid isPermaLink="true">${url}</guid><pubDate>${rfc822(a.date)}</pubDate><category>${esc(a.category.name)}</category><description>${esc(a.description)}</description><content:encoded><![CDATA[${a.html.replace(/]]>/g, ']]]]><![CDATA[>')}]]></content:encoded></item>`;
  }).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>${esc(`${RESOURCES_TITLE} · ${SITE_NAME}`)}</title><link>${abs('/ressources')}</link><description>${esc(RESOURCES_DESCRIPTION)}</description><language>fr-FR</language><lastBuildDate>${rfc822(lastUpdate())}</lastBuildDate><atom:link href="${abs('/ressources/rss.xml')}" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

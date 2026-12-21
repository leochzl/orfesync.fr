import { and, eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { pageContext, pageMetadata, type HostParams } from '@/core/page';
import { getDb } from '@/core/site';

export const generateMetadata = ({ params }: { params: HostParams }) => pageMetadata(params, { title: 'Merci', path: '/commande/merci', noindex: true });

/**
 * Numéro de la commande payée (`?s={CHECKOUT_SESSION_ID}`). Le numéro est donné par le webhook au paiement : s'il n'est
 * pas encore arrivé, on patiente un court instant, puis la page s'affiche sans numéro (il est dans l'e-mail).
 */
async function orderNumber(siteId: string, sessionId: string | undefined): Promise<number | undefined> {
  if (!sessionId || !/^cs_[A-Za-z0-9_]{10,200}$/.test(sessionId)) return undefined;
  const db = getDb();
  for (let i = 0; i < 4; i++) {
    const [o] = await db.select({ number: schema.siteOrder.number, status: schema.siteOrder.status }).from(schema.siteOrder)
      .where(and(eq(schema.siteOrder.stripeSessionId, sessionId), eq(schema.siteOrder.siteId, siteId)));
    if (!o) return undefined;
    if (o.number) return o.number;
    if (o.status !== 'pending' && o.status !== 'expired') return undefined;
    await new Promise((r) => setTimeout(r, 750));
  }
  return undefined;
}

export default async function ThankYouPage({ params, searchParams }: { params: HostParams; searchParams: Promise<{ s?: string }> }) {
  const { theme, site, ctx } = await pageContext(params);
  const n = ctx.site.row ? await orderNumber(ctx.site.id, (await searchParams).s).catch(() => undefined) : undefined;
  return <theme.ThankYou site={site} {...(n ? { number: n } : {})} />;
}

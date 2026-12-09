// Worker Cloudflare = handler OpenNext + Cron Triggers (wrangler.jsonc > triggers.crons).
// Chaque déclenchement appelle la route de cron interne, avec le même contrôle `Bearer CRON_SECRET`.
// @ts-nocheck — .open-next/worker.js n'existe qu'après `opennextjs-cloudflare build`.
import handler from './.open-next/worker.js';

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js';

/** Expression cron → route. Doit rester aligné sur wrangler.jsonc. */
const ROUTES = { '0 * * * *': '/api/cron/hourly', '30 6 * * *': '/api/cron/daily' };

/**
 * `Cache-Control: no-transform` sur les pages HTML : Cloudflare n'y injecte pas le script
 * Web Analytics (activé en automatique sur la zone orfesync.fr). L'app ne doit jamais être mesurée.
 */
function noTransform(res) {
  if (!(res.headers.get('content-type') ?? '').includes('text/html')) return res;
  const out = new Response(res.body, res);
  const cc = out.headers.get('cache-control');
  if (!cc?.includes('no-transform')) out.headers.set('cache-control', cc ? `${cc}, no-transform` : 'no-transform');
  return out;
}

export default {
  async fetch(request, env, ctx) {
    return noTransform(await handler.fetch(request, env, ctx));
  },
  async scheduled(controller, env, ctx) {
    const path = ROUTES[controller.cron];
    if (!path || !env.CRON_SECRET) return;
    const req = new Request(`${env.BETTER_AUTH_URL || 'https://app.orfesync.fr'}${path}`, {
      headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const res = await handler.fetch(req, env, ctx);
    if (!res.ok) throw new Error(`${path} → ${res.status}`); // visible dans les logs Workers
  },
};

// Worker Cloudflare = handler OpenNext + `Cache-Control: no-transform` sur les pages HTML :
// Cloudflare n'y injecte pas le script Web Analytics (activé en automatique sur la zone orfesync.fr).
// @ts-nocheck — .open-next/worker.js n'existe qu'après `opennextjs-cloudflare build`.
import handler from './.open-next/worker.js';

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js';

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
};

// Worker Cloudflare = handler OpenNext tel quel (point d'entrée gardé pour ajouter un traitement plus tard).
// @ts-nocheck — .open-next/worker.js n'existe qu'après `opennextjs-cloudflare build`.
import handler from './.open-next/worker.js';

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js';

export default {
  async fetch(request, env, ctx) {
    return handler.fetch(request, env, ctx);
  },
};

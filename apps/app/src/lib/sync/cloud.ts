'use client';
import type { SyncBackend } from '@orfesync/sync';

/**
 * Cloud OrfèSync (par défaut) : les fichiers transitent par notre Worker vers R2, sous `users/{compte}/sauvegardes/`.
 * Le serveur force le préfixe du compte connecté : un compte ne peut lire que ses propres fichiers.
 */
export class CloudError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

async function call(method: string, name?: string, body?: Uint8Array, mime?: string) {
  const r = await fetch(`/api/storage${name ? `?name=${encodeURIComponent(name)}` : ''}`, {
    method,
    headers: mime ? { 'content-type': mime } : undefined,
    body: body ? (body.slice().buffer as ArrayBuffer) : undefined,
    cache: 'no-store',
  });
  if (r.status === 401) throw new CloudError(401, 'Reconnectez-vous pour sauvegarder dans le Cloud OrfèSync.');
  if (r.status === 503) {
    const j = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new CloudError(503, j.message ?? 'Le Cloud OrfèSync n’est pas configuré sur ce serveur.');
  }
  if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new CloudError(r.status, `Cloud OrfèSync : erreur ${r.status}`);
  return r;
}

export const cloudBackend: SyncBackend = {
  async list() {
    return ((await (await call('GET')).json()) as { files: { name: string; modified: number; size: number }[] }).files;
  },
  async read(name) {
    return new Uint8Array(await (await call('GET', name)).arrayBuffer());
  },
  async write(name, data, mime) {
    await call('PUT', name, data, mime);
  },
  async remove(name) {
    await call('DELETE', name);
  },
};

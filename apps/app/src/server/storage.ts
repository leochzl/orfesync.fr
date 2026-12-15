import 'server-only';
import { AwsClient } from 'aws4fetch';

/** Client S3 (Cloudflare R2, bucket `orfesync-public`). */
export function getS3() {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  const client = new AwsClient({ accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, service: 's3', region: S3_REGION || 'auto' });
  const base = `${S3_ENDPOINT.replace(/\/$/, '')}/${S3_BUCKET}`;
  return { client, base };
}

/** Noms autorisés dans le dossier de sauvegarde d'un compte (docs/2_ARCHITECTURE.md §5.2). */
export const BACKUP_NAME_RE = /^(atelier\.json|appareil-[A-Za-z0-9_-]{1,64}\.orfe|historique-\d{4}-\d{2}-\d{2}-[A-Za-z0-9_-]{1,64}\.orfe|photo-[A-Za-z0-9_-]{1,64}\.orfp)$/;
export const backupPrefix = (userId: string) => `users/${userId}/sauvegardes/`;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;

const xmlValues = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}>([^<]*)</${tag}>`, 'g'))].map((m) => m[1]!);

export async function s3List(prefix: string): Promise<{ key: string; modified: number; size: number }[]> {
  const s3 = getS3()!;
  const out: { key: string; modified: number; size: number }[] = [];
  let token = '';
  do {
    const url = new URL(s3.base);
    url.searchParams.set('list-type', '2');
    url.searchParams.set('prefix', prefix);
    if (token) url.searchParams.set('continuation-token', token);
    const r = await s3.client.fetch(url.toString());
    if (!r.ok) throw new Error(`S3 list ${r.status}`);
    const xml = await r.text();
    for (const block of xml.split('<Contents>').slice(1)) {
      const key = xmlValues(block, 'Key')[0];
      if (!key) continue;
      out.push({ key, modified: new Date(xmlValues(block, 'LastModified')[0] ?? 0).getTime(), size: Number(xmlValues(block, 'Size')[0] ?? 0) });
    }
    token = xml.includes('<IsTruncated>true</IsTruncated>') ? (xmlValues(xml, 'NextContinuationToken')[0] ?? '') : '';
  } while (token);
  return out;
}

export async function s3Get(key: string) {
  const s3 = getS3()!;
  return s3.client.fetch(`${s3.base}/${key.split('/').map(encodeURIComponent).join('/')}`);
}

export async function s3Put(key: string, body: ArrayBuffer | Uint8Array | string, contentType: string, extra: Record<string, string> = {}) {
  const s3 = getS3()!;
  // corps en mémoire, longueur explicite : passé tel quel à `client.fetch`, il partait en flux sans longueur au-delà
  // de quelques dizaines de ko et R2 répondait 411 (Length Required).
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body instanceof Uint8Array ? body : new Uint8Array(body);
  const signed = await s3.client.sign(`${s3.base}/${key.split('/').map(encodeURIComponent).join('/')}`, { method: 'PUT', headers: { 'content-type': contentType, ...extra }, body: bytes as BodyInit });
  signed.headers.set('content-length', String(bytes.byteLength));
  const r = await fetch(signed.url, { method: 'PUT', headers: signed.headers, body: bytes as BodyInit, cache: 'no-store' });
  if (!r.ok) throw new Error(`S3 put ${r.status}`);
}

export async function s3Delete(key: string) {
  const s3 = getS3()!;
  await s3.client.fetch(`${s3.base}/${key.split('/').map(encodeURIComponent).join('/')}`, { method: 'DELETE' });
}

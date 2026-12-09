import 'server-only';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
export { sealToken, openToken } from './token-seal';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file', 'openid', 'email'];
export const FOLDER_NAME = 'OrfèSync';

export const driveConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.DRIVE_TOKEN_KEY);
/** `origin` = publicOrigin(req) : l'adresse doit être déclarée dans Google Cloud (URI de redirection). */
export const redirectUri = (origin: string) => `${origin}/api/drive/callback`;

export async function exchangeCode(code: string, origin: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(origin), grant_type: 'authorization_code' }),
  });
  if (!r.ok) throw new Error(`Google token ${r.status}`);
  return (await r.json()) as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string; scope: string };
}

export async function refreshAccess(refreshToken: string) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: 'refresh_token' }),
  });
  if (!r.ok) throw Object.assign(new Error(`Google refresh ${r.status}`), { status: r.status });
  return (await r.json()) as { access_token: string; expires_in: number };
}

/** Trouve ou crée le dossier « OrfèSync » (visible par l'app grâce à drive.file car créé par elle). */
export async function ensureFolder(accessToken: string) {
  const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='orfesync' and value='root' }`);
  const l = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&spaces=drive`, { headers: { authorization: `Bearer ${accessToken}` } });
  const found = ((await l.json()) as { files?: { id: string }[] }).files?.[0];
  if (found) return found.id;
  const c = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder', appProperties: { orfesync: 'root' }, description: 'Données de synchronisation OrfèSync (ne pas modifier à la main).' }),
  });
  if (!c.ok) throw new Error(`Création du dossier impossible (${c.status})`);
  return ((await c.json()) as { id: string }).id;
}

export async function getLink(userId: string) {
  const [row] = await createDb(process.env.DATABASE_URL!).select().from(schema.driveLink).where(eq(schema.driveLink.userId, userId));
  return row;
}

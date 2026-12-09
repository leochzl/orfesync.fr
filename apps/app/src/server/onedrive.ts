import 'server-only';
import { eq } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { idTokenClaims, sealToken } from './token-seal';

/**
 * OneDrive (Microsoft Graph) — comptes personnels ET professionnels (tenant « common »).
 * Scope Files.ReadWrite.AppFolder : l'app ne voit QUE son dossier « Applications/OrfèSync », jamais le reste du OneDrive.
 */
export const ONEDRIVE_SCOPES = ['openid', 'email', 'profile', 'offline_access', 'Files.ReadWrite.AppFolder'];
const TENANT = () => process.env.MICROSOFT_TENANT || 'common';
export const authorizeUrl = () => `https://login.microsoftonline.com/${TENANT()}/oauth2/v2.0/authorize`;
const tokenUrl = () => `https://login.microsoftonline.com/${TENANT()}/oauth2/v2.0/token`;

export const onedriveConfigured = () => !!(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET && process.env.DRIVE_TOKEN_KEY);
/** `origin` = publicOrigin(req) : l'adresse doit être déclarée dans Microsoft Entra (URI de redirection). */
export const onedriveRedirectUri = (origin: string) => `${origin}/api/onedrive/callback`;

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; id_token?: string; scope: string };

async function token(params: Record<string, string>) {
  const r = await fetch(tokenUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.MICROSOFT_CLIENT_ID!, client_secret: process.env.MICROSOFT_CLIENT_SECRET!, scope: ONEDRIVE_SCOPES.join(' '), ...params }),
  });
  if (!r.ok) {
    const err = ((await r.json().catch(() => ({}))) as { error?: string }).error;
    throw Object.assign(new Error(`Microsoft token ${r.status} ${err ?? ''}`), { status: r.status, oauthError: err });
  }
  return (await r.json()) as TokenResponse;
}

export const exchangeOnedriveCode = (code: string, origin: string) => token({ code, redirect_uri: onedriveRedirectUri(origin), grant_type: 'authorization_code' });
export const refreshOnedrive = (refreshToken: string) => token({ refresh_token: refreshToken, grant_type: 'refresh_token' });

export function accountEmail(t: TokenResponse): string | null {
  const c = idTokenClaims(t.id_token);
  return (c.email as string | undefined) ?? (c.preferred_username as string | undefined) ?? null;
}

const db = () => createDb(process.env.DATABASE_URL!);

export async function getOnedriveLink(userId: string) {
  const [row] = await db().select().from(schema.onedriveLink).where(eq(schema.onedriveLink.userId, userId));
  return row;
}
export async function saveOnedriveLink(userId: string, refreshToken: string, email?: string | null) {
  const values = { refreshTokenEnc: sealToken(refreshToken), updatedAt: new Date(), ...(email !== undefined ? { accountEmail: email } : {}) };
  await db().insert(schema.onedriveLink).values({ userId, ...values }).onConflictDoUpdate({ target: schema.onedriveLink.userId, set: values });
}
export const deleteOnedriveLink = (userId: string) => db().delete(schema.onedriveLink).where(eq(schema.onedriveLink.userId, userId));

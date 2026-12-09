import 'server-only';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Chiffrement au repos (AES-256-GCM) des jetons de renouvellement Google Drive et OneDrive.
 * Clé : DRIVE_TOKEN_KEY (base64, 32 octets) — commune aux deux services.
 */
const key = () => Buffer.from(process.env.DRIVE_TOKEN_KEY!, 'base64');
export const tokenKeyConfigured = () => !!process.env.DRIVE_TOKEN_KEY;

export function sealToken(token: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(token, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}
export function openToken(sealed: string) {
  const b = Buffer.from(sealed, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}

/** Lit les infos d'un id_token OpenID (déjà reçu directement du fournisseur en TLS : pas de vérification de signature nécessaire). */
export function idTokenClaims(idToken?: string): Record<string, unknown> {
  if (!idToken) return {};
  try { return JSON.parse(Buffer.from(idToken.split('.')[1]!, 'base64url').toString()) as Record<string, unknown>; } catch { return {}; }
}

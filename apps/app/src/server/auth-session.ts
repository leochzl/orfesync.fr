import 'server-only';
import type { NextRequest } from 'next/server';

/**
 * Identité du compte pour le préfixe S3.
 * - Avec Better Auth configuré (DATABASE_URL) : session serveur.
 * - En développement sans base : identifiant transmis par cookie (JAMAIS en production).
 */
export async function getSessionUserId(req: NextRequest): Promise<string | null> {
  if (process.env.DATABASE_URL) {
    const { getAuth } = await import('./auth');
    const session = await getAuth().api.getSession({ headers: req.headers }).catch(() => null);
    if (session?.user?.id) return session.user.id;
  }
  if (process.env.NODE_ENV === 'development') {
    const dev = req.cookies.get('ofs-dev-user')?.value;
    if (dev && /^[a-z0-9-]{8,64}$/i.test(dev)) return `dev-${dev}`;
  }
  return null;
}

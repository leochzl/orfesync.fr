import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAuth, type Auth } from '@orfesync/auth';
import { createDb } from '@orfesync/db-server';
import { ADMIN_URL } from '@/lib/urls';

let dev: Auth | undefined;
const build = () => createAuth({ appUrl: ADMIN_URL, cookiePrefix: 'ofadm', crossSubDomain: false, twoFactor: true });
export const getAuth = () => (process.env.NODE_ENV !== 'production' ? (dev ??= build()) : build());
export const db = () => createDb(process.env.DATABASE_URL!);

/** 2FA obligatoire (docs/15_ADMIN.md §5) — échappatoire d'urgence : ADMIN_2FA_OPTIONAL=1 sur le Worker. */
export const twoFactorRequired = () => process.env.ADMIN_2FA_OPTIONAL !== '1';

type AdminUser = { id: string; email: string; name: string; role?: string | null; twoFactorEnabled?: boolean | null };

/** Session admin, sans exiger la 2FA (page /securite qui sert justement à l'activer). */
export async function requireAdminSession(): Promise<AdminUser> {
  const s = await getAuth().api.getSession({ headers: await headers() }).catch(() => null);
  if (!s?.user) redirect('/login');
  const user = s.user as AdminUser;
  if (user.role !== 'admin') redirect('/login?refus=1');
  return user;
}

/** Garde de toutes les pages et actions : session admin + 2FA activée. */
export async function requireAdmin(): Promise<AdminUser> {
  const user = await requireAdminSession();
  if (twoFactorRequired() && !user.twoFactorEnabled) redirect('/securite');
  return user;
}

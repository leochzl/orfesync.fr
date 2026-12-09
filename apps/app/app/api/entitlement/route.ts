import { NextResponse, type NextRequest } from 'next/server';
import { getAuth } from '@/server/auth';
import { computeEntitlement, signEntitlement } from '@/server/entitlement';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: 'auth-not-configured' }, { status: 503 });
  const s = await getAuth().api.getSession({ headers: req.headers }).catch(() => null);
  if (!s?.user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const e = await computeEntitlement(s.user.id, new Date(s.user.createdAt));
  const token = await signEntitlement(s.user.id, { email: s.user.email, ...e });
  return NextResponse.json({ ...e, token, user: { id: s.user.id, name: s.user.name, email: s.user.email, role: (s.user as { role?: string }).role } }, { headers: { 'cache-control': 'no-store' } });
}

import 'server-only';
import type { NextRequest } from 'next/server';
import { getAuth } from './auth';

export async function requireUser(req: NextRequest) {
  if (!process.env.DATABASE_URL) return null;
  const s = await getAuth().api.getSession({ headers: req.headers }).catch(() => null);
  return s?.user ?? null;
}

import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/server/auth';

export const dynamic = 'force-dynamic';
const handler = (req: Request) => {
  if (!process.env.DATABASE_URL) return Response.json({ error: 'auth-not-configured' }, { status: 503 });
  return toNextJsHandler(getAuth()).POST(req);
};
const getHandler = (req: Request) => {
  if (!process.env.DATABASE_URL) return Response.json({ error: 'auth-not-configured' }, { status: 503 });
  return toNextJsHandler(getAuth()).GET(req);
};
export { handler as POST, getHandler as GET };

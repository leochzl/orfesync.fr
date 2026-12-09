import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
export async function GET() {
  return NextResponse.json({ ok: true, storage: !!process.env.S3_ENDPOINT, db: !!process.env.DATABASE_URL, at: new Date().toISOString() });
}

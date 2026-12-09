import { NextResponse, type NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { createDb, schema, SUPPORT_LIMITS } from '@orfesync/db-server';
import { emailHtml, sendEmail } from '@/server/email';
import { requireUser } from '@/server/session';

export const dynamic = 'force-dynamic';
const ADMIN = process.env.NEXT_PUBLIC_ADMIN_URL ?? 'https://management.orfesync.fr';

async function own(req: NextRequest, id: string) {
  const u = await requireUser(req);
  if (!u) return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) } as const;
  const db = createDb(process.env.DATABASE_URL!);
  const [t] = await db.select().from(schema.supportTicket).where(and(eq(schema.supportTicket.id, id), eq(schema.supportTicket.userId, u.id)));
  if (!t) return { error: NextResponse.json({ error: 'not found' }, { status: 404 }) } as const;
  return { u, db, t } as const;
}

/** Ajouter un message à ma demande (la rouvre si elle était résolue). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await own(req, (await params).id);
  if ('error' in r) return r.error;
  const { body: raw } = (await req.json().catch(() => ({}))) as { body?: string };
  const body = (raw ?? '').trim().slice(0, SUPPORT_LIMITS.body);
  if (body.length < 2) return NextResponse.json({ error: 'Message vide.' }, { status: 400 });
  await r.db.insert(schema.supportMessage).values({ id: crypto.randomUUID(), ticketId: r.t.id, author: 'user', body });
  await r.db.update(schema.supportTicket).set({ status: 'open', adminUnread: true, userUnread: false, updatedAt: new Date() }).where(eq(schema.supportTicket.id, r.t.id));
  const to = process.env.SUPPORT_EMAIL ?? process.env.RESEND_FROM ?? 'contact@orfesync.fr';
  await sendEmail({
    to, replyTo: r.u.email,
    subject: `[Support #${r.t.number}] Nouveau message — ${r.t.subject}`,
    text: `${r.u.name} a répondu sur la demande #${r.t.number}. ${ADMIN}/support/${r.t.id}`,
    html: emailHtml(`Demande #${r.t.number}`, [`${r.u.name} a ajouté un message :`, r.t.subject], { label: 'Ouvrir dans l’admin', url: `${ADMIN}/support/${r.t.id}` }),
  }).catch(() => {});
  return NextResponse.json({ ok: true });
}

/** `{ read: true }` : réponse lue · `{ resolved: true }` : je clos ma demande. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await own(req, (await params).id);
  if ('error' in r) return r.error;
  const b = (await req.json().catch(() => ({}))) as { read?: boolean; resolved?: boolean };
  if (b.read) await r.db.update(schema.supportTicket).set({ userUnread: false }).where(eq(schema.supportTicket.id, r.t.id));
  if (b.resolved) await r.db.update(schema.supportTicket).set({ status: 'resolved', userUnread: false, updatedAt: new Date() }).where(eq(schema.supportTicket.id, r.t.id));
  return NextResponse.json({ ok: true });
}

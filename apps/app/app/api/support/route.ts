import { NextResponse, type NextRequest } from 'next/server';
import { and, asc, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { createDb, isSupportKind, nextTicketNumber, sanitizeSupportContext, schema, SUPPORT_KINDS, SUPPORT_LIMITS } from '@orfesync/db-server';
import { emailHtml, sendEmail } from '@/server/email';
import { requireUser } from '@/server/session';

export const dynamic = 'force-dynamic';
const DAY = 864e5;
const ADMIN = process.env.NEXT_PUBLIC_ADMIN_URL ?? 'https://management.orfesync.fr';

/** Mes demandes au support, avec leurs messages (docs/16_AIDE_SUPPORT.md §4). */
export async function GET(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const db = createDb(process.env.DATABASE_URL!);
  const tickets = await db.select().from(schema.supportTicket).where(eq(schema.supportTicket.userId, u.id)).orderBy(desc(schema.supportTicket.updatedAt)).limit(50);
  const messages = tickets.length
    ? await db.select().from(schema.supportMessage).where(inArray(schema.supportMessage.ticketId, tickets.map((t) => t.id))).orderBy(asc(schema.supportMessage.createdAt))
    : [];
  return NextResponse.json(
    {
      tickets: tickets.map((t) => ({
        id: t.id, number: t.number, kind: t.kind, subject: t.subject, status: t.status, unread: t.userUnread,
        createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(),
        messages: messages.filter((m) => m.ticketId === t.id).map((m) => ({ id: m.id, author: m.author, body: m.body, createdAt: m.createdAt.toISOString() })),
      })),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

/** Nouvelle demande. Le texte est rédigé par l'atelier, averti de ne mettre aucune donnée personnelle de ses clients ; le contexte joint est purement technique. */
export async function POST(req: NextRequest) {
  const u = await requireUser(req);
  if (!u) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { kind?: string; subject?: string; body?: string; context?: unknown };
  const subject = (b.subject ?? '').trim().slice(0, SUPPORT_LIMITS.subject);
  const body = (b.body ?? '').trim().slice(0, SUPPORT_LIMITS.body);
  if (!isSupportKind(b.kind)) return NextResponse.json({ error: 'Type de demande invalide.' }, { status: 400 });
  if (subject.length < 3) return NextResponse.json({ error: 'Donnez un titre à votre demande.' }, { status: 400 });
  if (body.length < 5) return NextResponse.json({ error: 'Décrivez votre demande en quelques mots.' }, { status: 400 });

  const db = createDb(process.env.DATABASE_URL!);
  const [count] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.supportTicket)
    .where(and(eq(schema.supportTicket.userId, u.id), gt(schema.supportTicket.createdAt, new Date(Date.now() - DAY))));
  if ((count?.n ?? 0) >= SUPPORT_LIMITS.perDay) return NextResponse.json({ error: 'Vous avez envoyé beaucoup de demandes aujourd’hui. Écrivez-nous à contact@orfesync.fr.' }, { status: 429 });

  const id = crypto.randomUUID();
  const context = sanitizeSupportContext(b.context);
  let number = 0;
  for (let attempt = 0; attempt < 4 && !number; attempt++) {
    const n = await nextTicketNumber(db);
    try {
      await db.insert(schema.supportTicket).values({ id, number: n, userId: u.id, kind: b.kind, subject, context, status: 'new', adminUnread: true, userUnread: false });
      number = n;
    } catch (e) {
      if (attempt === 3 || !String(e).includes('unique')) throw e;
    }
  }
  await db.insert(schema.supportMessage).values({ id: crypto.randomUUID(), ticketId: id, author: 'user', body });

  // Alerte à l'équipe : titre et lien seulement, le message reste dans l'admin.
  const to = process.env.SUPPORT_EMAIL ?? process.env.RESEND_FROM ?? 'contact@orfesync.fr';
  await sendEmail({
    to,
    replyTo: u.email,
    subject: `[Support #${number}] ${SUPPORT_KINDS[b.kind].short} — ${subject}`,
    text: `Nouvelle demande #${number} de ${u.name} (${u.email}) : ${subject}\n\nÀ lire et à traiter dans l'admin : ${ADMIN}/support/${id}`,
    html: emailHtml(`Demande #${number}`, [`${SUPPORT_KINDS[b.kind].short} de ${u.name} (${u.email}) :`, subject], { label: 'Ouvrir dans l’admin', url: `${ADMIN}/support/${id}` }),
  }).catch(() => {});

  return NextResponse.json({ ok: true, id, number });
}

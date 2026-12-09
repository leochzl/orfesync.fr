import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, gt, sql } from 'drizzle-orm';
import { createDb, schema } from '@orfesync/db-server';
import { emailHtml, sendEmail } from '@/server/email';
import { getSessionUserId } from '@/server/auth-session';

export const dynamic = 'force-dynamic';

/**
 * E-mails métier de l'atelier : facture / devis / avoir (PDF joint), relance, ticket de caisse, suivi de commande.
 * Le contenu (texte, PDF) est produit sur l'appareil ; le serveur l'envoie (Resend) et ne garde qu'une trace
 * minimale dans `email_log` : type, statut, empreinte du destinataire (jamais l'adresse ni le contenu).
 * Format de la requête = `MailPayload` (src/lib/domain/outbox.ts).
 */
const TEMPLATES = new Set(['invoice', 'receipt', 'reminder', 'order']);
const MAX_PER_DAY = 300;
const MAX_ATTACHMENT_BASE64 = 5_600_000; // ≈ 4 Mo
const EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/;

type Body = {
  template?: string;
  to?: string;
  subject?: string;
  title?: string;
  paragraphs?: unknown;
  replyTo?: string;
  link?: { label?: string; url?: string };
  attachment?: { filename?: string; contentBase64?: string };
};

async function toHash(to: string) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${process.env.BETTER_AUTH_SECRET ?? ''}:${to.trim().toLowerCase()}`)));
  return Buffer.from(d).toString('hex');
}

/** Envoi avec pièce jointe (Resend `attachments`). Sans clé : rien n'est envoyé, trace en console (développement). */
async function sendWithAttachment(o: { to: string; subject: string; text: string; html: string; replyTo?: string; attachment: { filename: string; content: string } }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email:dev] → (destinataire masqué)\n${o.subject}\n${o.text}\n[pièce jointe : ${o.attachment.filename}, ${Math.round((o.attachment.content.length * 3) / 4 / 1024)} Ko]`);
    return;
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? process.env.RESEND_FROM ?? 'OrfèSync <bonjour@orfesync.fr>',
      to: o.to,
      subject: o.subject,
      text: o.text,
      html: o.html,
      reply_to: o.replyTo,
      attachments: [{ filename: o.attachment.filename, content: o.attachment.content }],
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}`);
}

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId(req);
  if (!userId) return NextResponse.json({ error: 'Session expirée : reconnectez-vous.' }, { status: 401 });

  const b = (await req.json().catch(() => ({}))) as Body;
  const template = String(b.template ?? '');
  const to = String(b.to ?? '').trim();
  const subject = String(b.subject ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  const title = String(b.title ?? subject).replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  const paragraphs = Array.isArray(b.paragraphs) ? b.paragraphs.filter((p): p is string => typeof p === 'string').map((p) => p.slice(0, 4000)).slice(0, 30) : [];
  const replyTo = b.replyTo && EMAIL_RE.test(b.replyTo.trim()) ? b.replyTo.trim() : undefined;
  const link = b.link?.url && /^https:\/\//i.test(b.link.url) && b.link.url.length < 500 ? { label: String(b.link.label ?? 'Ouvrir').slice(0, 60), url: b.link.url } : undefined;

  if (!TEMPLATES.has(template)) return NextResponse.json({ error: 'Type d’e-mail inconnu.' }, { status: 400 });
  if (!EMAIL_RE.test(to) || to.length > 254) return NextResponse.json({ error: 'Adresse e-mail invalide.' }, { status: 400 });
  if (!subject || !paragraphs.length) return NextResponse.json({ error: 'Objet ou message manquant.' }, { status: 400 });
  let attachment: { filename: string; content: string } | undefined;
  if (b.attachment) {
    const filename = String(b.attachment.filename ?? '').replace(/[^\w.\- ]/g, '').slice(0, 100);
    const content = String(b.attachment.contentBase64 ?? '');
    if (!/\.pdf$/i.test(filename) || !content || !/^[A-Za-z0-9+/=]+$/.test(content)) return NextResponse.json({ error: 'Pièce jointe invalide (PDF attendu).' }, { status: 400 });
    if (content.length > MAX_ATTACHMENT_BASE64) return NextResponse.json({ error: 'Pièce jointe trop lourde (4 Mo au plus).' }, { status: 413 });
    attachment = { filename, content };
  }

  const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
  if (db) {
    const [count] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.emailLog)
      .where(and(eq(schema.emailLog.userId, userId), gt(schema.emailLog.at, new Date(Date.now() - 864e5))));
    if ((count?.n ?? 0) >= MAX_PER_DAY) return NextResponse.json({ error: 'Beaucoup d’e-mails envoyés aujourd’hui : réessayez demain ou écrivez-nous.' }, { status: 429 });
  }

  const text = [...paragraphs, ...(link ? [`${link.label} : ${link.url}`] : [])].join('\n\n');
  const html = emailHtml(title, paragraphs, link, { preheader: paragraphs.find((p) => !/^bonjour/i.test(p)) ?? title });
  let status: 'sent' | 'failed' = 'sent';
  try {
    if (attachment) await sendWithAttachment({ to, subject, text, html, attachment, ...(replyTo ? { replyTo } : {}) });
    else await sendEmail({ to, subject, text, html, ...(replyTo ? { replyTo } : {}) });
  } catch (e) {
    status = 'failed';
    console.error('[mail]', template, (e as Error).message);
  }
  if (db) {
    await db
      .insert(schema.emailLog)
      .values({ id: crypto.randomUUID(), userId, kind: template, toHash: await toHash(to), status })
      .catch((e: unknown) => console.error('[mail] email_log', (e as Error).message));
  }
  if (status === 'failed') return NextResponse.json({ error: 'L’envoi a échoué, il sera retenté.' }, { status: 502 });
  return NextResponse.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
}

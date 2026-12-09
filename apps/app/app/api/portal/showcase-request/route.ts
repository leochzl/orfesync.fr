import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { schema } from '@orfesync/db-server';
import { SLUG_RE } from '@orfesync/db-server/showcase';
import { emailHtml, sendEmail } from '@orfesync/auth/email';
import { findLive, getDb, ipHash } from '@/server/publications';

export const dynamic = 'force-dynamic';

const WEB = (process.env.NEXT_PUBLIC_WEB_URL ?? 'https://orfesync.fr').replace(/\/$/, '');
const cors = { 'access-control-allow-origin': WEB, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' };
const hits = new Map<string, number[]>();

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: cors });
}

/**
 * Demande de sur-mesure depuis une vitrine (orfesync.fr/a/{slug}) : envoyée par e-mail à l'atelier, réponse directe
 * à la personne (reply-to). Rien n'est stocké hormis la trace d'envoi (type, statut, empreinte du destinataire).
 */
export async function POST(req: NextRequest) {
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: 'indisponible' }, { status: 503, headers: cors });
  const b = (await req.json().catch(() => null)) as { slug?: string; name?: string; email?: string; message?: string; turnstile?: string } | null;
  const slug = b?.slug ?? '';
  const name = (b?.name ?? '').trim().slice(0, 80);
  const email = (b?.email ?? '').trim().toLowerCase().slice(0, 120);
  const message = (b?.message ?? '').trim().slice(0, 3000);
  if (!SLUG_RE.test(slug) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.length < 10)
    return NextResponse.json({ error: 'Merci de remplir votre nom, votre e-mail et votre message (10 caractères au moins).' }, { status: 400, headers: cors });

  // Limite simple par adresse (instance) : 5 demandes / heure.
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const key = (await ipHash(ip)) ?? 'anon';
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) return NextResponse.json({ error: 'Trop de demandes, réessayez plus tard.' }, { status: 429, headers: cors });
  hits.set(key, [...recent, now]);

  if (process.env.TURNSTILE_SECRET_KEY) {
    const form = new FormData();
    form.append('secret', process.env.TURNSTILE_SECRET_KEY);
    form.append('response', b?.turnstile ?? '');
    if (ip) form.append('remoteip', ip);
    const v = (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then((r) => r.json()).catch(() => ({ success: false }))) as { success: boolean };
    if (!v.success) return NextResponse.json({ error: 'Vérification anti-robot échouée, rechargez la page.' }, { status: 400, headers: cors });
  }

  const db = getDb();
  const pub = await findLive(db, { slug });
  if (!pub || pub.kind !== 'showcase' || !(pub.payload as { customRequests?: boolean }).customRequests)
    return NextResponse.json({ error: 'Cette vitrine n’accepte pas de demande pour le moment.' }, { status: 404, headers: cors });
  const [owner] = await db.select({ email: schema.user.email }).from(schema.user).where(eq(schema.user.id, pub.userId));
  if (!owner) return NextResponse.json({ error: 'introuvable' }, { status: 404, headers: cors });

  let status: 'sent' | 'failed' = 'sent';
  try {
    await sendEmail({
      to: owner.email,
      replyTo: email,
      subject: `Demande de sur-mesure de ${name}`,
      text: `${name} (${email}) vous écrit depuis votre vitrine :\n\n${message}\n\nRépondez directement à cet e-mail pour lui écrire.`,
      html: emailHtml('Nouvelle demande de sur-mesure', [`${name} (${email}) vous écrit depuis votre vitrine :`, message, 'Répondez directement à cet e-mail pour lui écrire.'], undefined, { footnote: 'Envoyé par OrfèSync depuis votre vitrine. Ce message n’est pas conservé par OrfèSync.' }),
    });
  } catch (e) {
    console.error('[showcase-request]', e);
    status = 'failed';
  }
  const toHash = Buffer.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(owner.email)))).toString('hex').slice(0, 32);
  await db.insert(schema.emailLog).values({ id: crypto.randomUUID(), userId: pub.userId, kind: 'custom_request', toHash, status }).catch(() => {});
  if (status === 'failed') return NextResponse.json({ error: 'Envoi impossible pour le moment, réessayez plus tard.' }, { status: 502, headers: cors });
  return NextResponse.json({ ok: true }, { headers: cors });
}

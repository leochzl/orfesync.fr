import { NextResponse, type NextRequest } from 'next/server';
import { verifyTurnstile } from '@/turnstile';
import { emailHtml, sendEmail } from '@orfesync/auth/email';
import { NEEDS, OFFERS, PLATFORMS, TIMINGS, labelOf } from '@/site-quote';

export const dynamic = 'force-dynamic';
const hits = new Map<string, number[]>();

/*
 * Demande de devis « création de site relié à OrfèSync » (docs/16_SITE_CONNECTE.md §6).
 * Rien n'est stocké : la demande part par e-mail à CONTACT_EMAIL, réponse directe via reply-to.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? 'local';
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) return NextResponse.json({ error: 'Trop de demandes, réessayez plus tard.' }, { status: 429 });

  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (k: string, max: number) => (typeof b[k] === 'string' ? (b[k] as string).trim().slice(0, max) : '');
  if (str('website', 200)) return NextResponse.json({ ok: true }); // pot de miel anti-robots
  if (!(await verifyTurnstile(str('cf-turnstile-response', 4000), req.headers.get('cf-connecting-ip')))) return NextResponse.json({ error: 'Vérification anti-robot non validée. Attendez une seconde puis réessayez.' }, { status: 400 });

  const email = str('email', 200).toLowerCase();
  const firstName = str('firstName', 80);
  const lastName = str('lastName', 80);
  const atelier = str('atelier', 120);
  const phone = str('phone', 30);
  const url = str('url', 200);
  const message = str('message', 5000);
  const needs = (Array.isArray(b.needs) ? b.needs : []).filter((v): v is string => typeof v === 'string').map((v) => labelOf(NEEDS, v)).filter(Boolean);
  const platform = labelOf(PLATFORMS, str('platform', 40));
  const offer = labelOf(OFFERS, str('offer', 40));
  const timing = labelOf(TIMINGS, str('timing', 40));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !firstName || !atelier || !needs.length) {
    return NextResponse.json({ error: 'Merci de compléter les champs obligatoires.' }, { status: 400 });
  }
  const to = process.env.CONTACT_EMAIL || process.env.SUPERADMIN_EMAIL;
  if (!to) return NextResponse.json({ error: 'Service indisponible, réessayez plus tard.' }, { status: 503 });
  hits.set(ip, [...recent, now]);

  const name = `${firstName} ${lastName}`.trim();
  const lines = [
    `${name} — ${email}${phone ? ` — ${phone}` : ''}`,
    `Atelier : ${atelier}`,
    `Site actuel : ${url || 'non indiqué'} · Plateforme : ${platform ?? 'non indiquée'}`,
    `Besoins : ${needs.join(', ')}`,
    `Offre : ${offer ?? 'non indiquée'} · Délai : ${timing ?? 'non indiqué'}`,
    message ? `Projet :\n${message}` : 'Pas de message.',
    'Répondez directement à cet e-mail pour lui écrire.',
  ];
  try {
    await sendEmail({
      to, replyTo: email,
      subject: `[Devis site] ${atelier} — ${name}`,
      text: lines.join('\n\n'),
      html: emailHtml('Nouvelle demande de devis : création de site', lines),
    });
  } catch (e) {
    console.error('[devis] e-mail non envoyé', e);
    return NextResponse.json({ error: 'La demande n’a pas pu partir. Réessayez dans un instant.' }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

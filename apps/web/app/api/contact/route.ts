import { NextResponse, type NextRequest } from 'next/server';
import { verifyTurnstile } from '@/turnstile';
import { emailHtml, sendEmail } from '@orfesync/auth/email';

export const dynamic = 'force-dynamic';
const hits = new Map<string, number[]>();

// Garder synchronisé avec SUBJECTS de src/components/contact-form.tsx
const SUBJECTS: Record<string, string> = {
  essai: 'Question avant l’essai',
  aide: 'Aide sur l’app',
  partenariat: 'Partenariat / presse',
  autre: 'Autre',
};

/*
 * Formulaire de contact du site (docs/2_ARCHITECTURE.md § Site — page Contact).
 * Rien n'est stocké : le message part par e-mail à CONTACT_EMAIL (contact@orfesync.fr), réponse directe via reply-to.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? 'local';
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) return NextResponse.json({ error: 'Trop de messages, réessayez plus tard.' }, { status: 429 });

  const b = (await req.json().catch(() => ({}))) as Record<string, string>;
  if (b.website) return NextResponse.json({ ok: true }); // pot de miel anti-robots
  if (!(await verifyTurnstile(b['cf-turnstile-response'], req.headers.get('cf-connecting-ip')))) return NextResponse.json({ error: 'Vérification anti-robot non validée. Attendez une seconde puis réessayez.' }, { status: 400 });
  const email = (b.email ?? '').trim().toLowerCase();
  const firstName = (b.firstName ?? '').trim().slice(0, 80);
  const lastName = (b.lastName ?? '').trim().slice(0, 80);
  const key = b.subject ?? '';
  const message = (b.message ?? '').trim().slice(0, 5000);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !firstName || !message || !Object.hasOwn(SUBJECTS, key)) {
    return NextResponse.json({ error: 'Merci de compléter les champs obligatoires.' }, { status: 400 });
  }
  const to = process.env.CONTACT_EMAIL || process.env.SUPERADMIN_EMAIL;
  if (!to) return NextResponse.json({ error: 'Service indisponible, réessayez plus tard.' }, { status: 503 });
  hits.set(ip, [...recent, now]);

  const subject = SUBJECTS[key]!;
  const name = `${firstName} ${lastName}`.trim();
  const lines = [`${name} — ${email}`, `Sujet : ${subject}`, message, 'Répondez directement à cet e-mail pour lui écrire.'];
  try {
    await sendEmail({
      to, replyTo: email,
      subject: `[Contact] ${subject} — ${name}`,
      text: lines.join('\n\n'),
      html: emailHtml('Nouveau message de contact', lines),
    });
  } catch (e) {
    console.error('[contact] e-mail non envoyé', e);
    return NextResponse.json({ error: 'Le message n’a pas pu partir. Réessayez dans un instant.' }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

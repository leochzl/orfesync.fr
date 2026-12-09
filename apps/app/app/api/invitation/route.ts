import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, gt } from 'drizzle-orm';
import { createDb, schema, DEFAULT_TRIAL_DAYS, trialLabel } from '@orfesync/db-server';
import { hashPassword } from 'better-auth/crypto';

export const dynamic = 'force-dynamic';

async function findInvite(token: string) {
  const db = createDb(process.env.DATABASE_URL!);
  const [inv] = await db.select().from(schema.trialRequest).where(and(eq(schema.trialRequest.inviteToken, token), eq(schema.trialRequest.status, 'approved'), gt(schema.trialRequest.inviteExpiresAt, new Date())));
  return { db, inv };
}

/** GET ?token= → informations de l'invitation (prénom, e-mail, durée d'essai). */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') ?? '';
  if (!process.env.DATABASE_URL || token.length < 20) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const { inv } = await findInvite(token);
  if (!inv) return NextResponse.json({ error: 'Invitation invalide ou expirée.' }, { status: 404 });
  const trialDays = inv.trialDays ?? DEFAULT_TRIAL_DAYS;
  return NextResponse.json({ email: inv.email, firstName: inv.firstName, lastName: inv.lastName, trialDays, trialLabel: trialLabel(trialDays) });
}

/**
 * POST { token, password } → crée le compte (inscription publique fermée : uniquement sur invitation).
 * Compte pré-créé par l'admin (`trial_request.user_id`) : on lui ajoute seulement son mot de passe.
 * L'essai est créé « en attente » : il démarre à la première connexion (docs/15_ADMIN.md §2).
 */
export async function POST(req: NextRequest) {
  const { token, password } = (await req.json()) as { token: string; password: string };
  if (!token || !password || password.length < 8) return NextResponse.json({ error: 'Mot de passe trop court (8 caractères minimum).' }, { status: 400 });
  const { db, inv } = await findInvite(token);
  if (!inv) return NextResponse.json({ error: 'Invitation invalide ou expirée.' }, { status: 404 });
  const email = inv.email.toLowerCase();
  const now = new Date();
  const trialDays = inv.trialDays ?? DEFAULT_TRIAL_DAYS;
  const [existing] = await db.select({ id: schema.user.id }).from(schema.user).where(eq(schema.user.email, email));
  let userId: string;
  if (existing) {
    // Seul un compte pré-créé par l'admin, encore sans mot de passe, peut être « réclamé » avec cette invitation.
    const [credential] = await db.select({ id: schema.account.id }).from(schema.account).where(and(eq(schema.account.userId, existing.id), eq(schema.account.providerId, 'credential')));
    if (inv.userId !== existing.id || credential) return NextResponse.json({ error: 'Un compte existe déjà pour cet e-mail. Connectez-vous.' }, { status: 409 });
    userId = existing.id;
  } else {
    userId = crypto.randomUUID();
    await db.insert(schema.user).values({ id: userId, email, name: `${inv.firstName} ${inv.lastName}`.trim(), emailVerified: true, role: email === (process.env.SUPERADMIN_EMAIL ?? '').toLowerCase() ? 'admin' : 'user', createdAt: now, updatedAt: now });
  }
  await db.insert(schema.account).values({ id: crypto.randomUUID(), accountId: userId, providerId: 'credential', userId, password: await hashPassword(password), createdAt: now, updatedAt: now });
  await db.update(schema.trialRequest).set({ status: 'converted', inviteToken: null, userId }).where(eq(schema.trialRequest.id, inv.id));
  await db.insert(schema.entitlement).values({ userId, status: 'trialing', trialDays }).onConflictDoNothing();
  return NextResponse.json({ ok: true, email: inv.email });
}

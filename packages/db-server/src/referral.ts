import { and, count, eq, gt, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { DEFAULT_TRIAL_DAYS } from './trial';

/**
 * Parrainage (docs/9_PROPAGATION.md §5). Paramètres À VALIDER par Léo : ils sont regroupés ici.
 * - filleul : essai prolongé de `referredBonusDays` jours ;
 * - parrain : 1 mois offert quand le filleul s'abonne (crédit Stripe, sinon essai prolongé), plafonné par an.
 */
export const REFERRAL = {
  referredBonusDays: 30,
  referrerRewardCents: 900,
  referrerTrialDays: 30,
  yearlyCap: 12,
  /** Durée de conservation du code par le site (cookie). */
  cookieDays: 60,
  /** Un compte ne peut se déclarer parrainé que dans ce délai après sa création. */
  claimWindowDays: 30,
} as const;

type Db = NodePgDatabase<typeof schema>;

export const REFERRAL_CODE_RE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;

/** Ramène une saisie à un code valide (minuscules, chiffres, tirets), sinon null. */
export function normalizeReferralCode(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  return REFERRAL_CODE_RE.test(s) ? s : null;
}

/** Codes réservés (pages du site, mots trompeurs). */
const RESERVED = new Set(['admin', 'orfesync', 'support', 'contact', 'aide', 'boutiques', 'tarifs', 'test', 'demo', 'null', 'undefined']);
export const isReservedCode = (c: string) => RESERVED.has(c);

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // sans 0/o, 1/l/i : lisible à l'oral et sur un QR imprimé
function suffix(n = 3) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
}

/** Racine lisible tirée d'un nom (« Atelier des Lices » → « lices »). */
export function codeStem(name: string | null | undefined): string {
  const words = (name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !['atelier', 'les', 'des', 'bijoux', 'creations', 'joaillerie', 'bijouterie'].includes(w));
  return (words.sort((a, b) => b.length - a.length)[0] ?? 'atelier').slice(0, 10);
}

/** Code du compte, créé à la première demande (idempotent, sûr en concurrence). */
export async function getOrCreateReferralCode(db: Db, userId: string, nameHint?: string | null) {
  const [row] = await db.select().from(schema.referralCode).where(eq(schema.referralCode.userId, userId));
  if (row) return row;
  const stem = codeStem(nameHint);
  for (let i = 0; i < 6; i++) {
    const code = `${stem}-${suffix(i < 3 ? 3 : 5)}`;
    const ins = await db.insert(schema.referralCode).values({ userId, code }).onConflictDoNothing().returning();
    if (ins[0]) return ins[0];
    // Conflit : soit le compte a obtenu son code entre-temps, soit le code est pris.
    const [again] = await db.select().from(schema.referralCode).where(eq(schema.referralCode.userId, userId));
    if (again) return again;
  }
  throw new Error('Code de parrainage impossible à créer.');
}

/** Code du compte s'il existe déjà (sans en créer : surfaces publiques). */
export async function findReferralCode(db: Db, userId: string): Promise<string | null> {
  const [row] = await db.select({ code: schema.referralCode.code }).from(schema.referralCode).where(eq(schema.referralCode.userId, userId));
  return row?.code ?? null;
}

/**
 * Prolonge l'essai d'un compte de `days` jours (référence = fin d'essai actuelle, ou création + durée par défaut).
 * Sans effet si le compte est abonné ou suspendu. Renvoie la nouvelle date de fin (ou null).
 */
export async function extendTrial(db: Db, userId: string, days: number, now = new Date()): Promise<Date | null> {
  const [u] = await db.select({ createdAt: schema.user.createdAt }).from(schema.user).where(eq(schema.user.id, userId));
  if (!u) return null;
  const [row] = await db.select().from(schema.entitlement).where(eq(schema.entitlement.userId, userId));
  if (!row) {
    const base = new Date(u.createdAt.getTime() + DEFAULT_TRIAL_DAYS * 864e5);
    const end = new Date(Math.max(base.getTime(), now.getTime()) + days * 864e5);
    await db.insert(schema.entitlement).values({ userId, status: 'trialing', trialStartedAt: u.createdAt, trialEndsAt: end, updatedAt: now })
      .onConflictDoNothing();
    return end;
  }
  if (row.status !== 'trialing' && row.status !== 'read_only') return null;
  if (row.status === 'read_only' && row.stripeSubscriptionId) return null; // ancien abonné : pas d'essai rouvert
  if (!row.trialEndsAt && row.trialDays) {
    // Essai « en attente » (démarre à la 1re connexion) : on allonge sa durée.
    await db.update(schema.entitlement).set({ trialDays: row.trialDays + days, updatedAt: now }).where(eq(schema.entitlement.userId, userId));
    return new Date(now.getTime() + (row.trialDays + days) * 864e5);
  }
  const current = row.trialEndsAt ?? new Date(u.createdAt.getTime() + DEFAULT_TRIAL_DAYS * 864e5);
  const end = new Date(Math.max(current.getTime(), now.getTime()) + days * 864e5);
  await db.update(schema.entitlement).set({ status: 'trialing', trialEndsAt: end, updatedAt: now }).where(eq(schema.entitlement.userId, userId));
  return end;
}

export type ClaimResult = { ok: true; already?: boolean; trialEndsAt?: string | null } | { ok: false; error: string };

/**
 * Le compte `referredId` déclare avoir été parrainé par `code`. Idempotent (un seul parrain par compte),
 * pas d'auto-parrainage, uniquement pour un compte récent. Le filleul reçoit son essai prolongé.
 */
export async function claimReferral(db: Db, referredId: string, rawCode: unknown, source?: string | null, now = new Date()): Promise<ClaimResult> {
  const code = normalizeReferralCode(rawCode);
  if (!code) return { ok: false, error: 'Code invalide.' };
  const [existing] = await db.select({ id: schema.referral.id }).from(schema.referral).where(eq(schema.referral.referredId, referredId));
  if (existing) return { ok: true, already: true };
  const [owner] = await db.select({ userId: schema.referralCode.userId }).from(schema.referralCode).where(eq(schema.referralCode.code, code));
  if (!owner) return { ok: false, error: 'Code inconnu.' };
  if (owner.userId === referredId) return { ok: false, error: 'Vous ne pouvez pas utiliser votre propre code.' };
  const [u] = await db.select({ createdAt: schema.user.createdAt }).from(schema.user).where(eq(schema.user.id, referredId));
  if (!u) return { ok: false, error: 'Compte introuvable.' };
  if (now.getTime() - u.createdAt.getTime() > REFERRAL.claimWindowDays * 864e5) return { ok: false, error: 'Le parrainage s’applique aux nouveaux comptes.' };
  const src = typeof source === 'string' ? source.replace(/[^\w-]/g, '').slice(0, 40) || null : null;
  const ins = await db.insert(schema.referral).values({ id: crypto.randomUUID(), referrerId: owner.userId, referredId, code, source: src, createdAt: now })
    .onConflictDoNothing().returning({ id: schema.referral.id });
  if (!ins[0]) return { ok: true, already: true };
  const end = await extendTrial(db, referredId, REFERRAL.referredBonusDays, now);
  return { ok: true, trialEndsAt: end?.toISOString() ?? null };
}

/**
 * Récompense du parrain quand le filleul `referredId` s'abonne. Idempotent : `rewardedAt` est posé AVANT la récompense
 * (verrou optimiste) et remis à NULL si elle échoue, pour que le prochain passage réessaie.
 * `credit(referrerId)` : crédit Stripe si le parrain est abonné ; renvoie false s'il ne l'est pas (→ essai prolongé).
 */
export async function rewardReferrer(db: Db, referredId: string, credit: (referrerId: string, referralId: string) => Promise<boolean>, now = new Date()) {
  const locked = await db.update(schema.referral).set({ rewardedAt: now })
    .where(and(eq(schema.referral.referredId, referredId), isNull(schema.referral.rewardedAt)))
    .returning({ id: schema.referral.id, referrerId: schema.referral.referrerId });
  const r = locked[0];
  if (!r) return null;
  try {
    const [n] = await db.select({ n: count() }).from(schema.referral)
      .where(and(eq(schema.referral.referrerId, r.referrerId), inArray(schema.referral.reward, ['credit', 'trial']), gt(schema.referral.rewardedAt, new Date(now.getTime() - 365 * 864e5))));
    let reward: 'credit' | 'trial' | 'capped';
    if ((n?.n ?? 0) >= REFERRAL.yearlyCap) reward = 'capped';
    else if (await credit(r.referrerId, r.id)) reward = 'credit';
    else reward = (await extendTrial(db, r.referrerId, REFERRAL.referrerTrialDays, now)) ? 'trial' : 'capped';
    await db.update(schema.referral).set({ reward }).where(eq(schema.referral.id, r.id));
    return reward;
  } catch (e) {
    await db.update(schema.referral).set({ rewardedAt: null }).where(eq(schema.referral.id, r.id)).catch(() => {});
    throw e;
  }
}

/** Compteurs d'un parrain : inscrits, abonnés (accès payant actif), mois gagnés. */
export async function referralStats(db: Db, referrerId: string) {
  const rows = await db
    .select({ status: schema.entitlement.status, sub: schema.entitlement.stripeSubscriptionId, reward: schema.referral.reward })
    .from(schema.referral)
    .leftJoin(schema.entitlement, eq(schema.entitlement.userId, schema.referral.referredId))
    .where(eq(schema.referral.referrerId, referrerId));
  return {
    signups: rows.length,
    subscribers: rows.filter((r) => !!r.sub && (r.status === 'active' || r.status === 'past_due')).length,
    monthsEarned: rows.filter((r) => r.reward === 'credit' || r.reward === 'trial').length,
  };
}

/** Admin : tous les codes avec leurs compteurs. */
export async function listReferralCodes(db: Db) {
  const codes = await db
    .select({ userId: schema.referralCode.userId, code: schema.referralCode.code, ambassador: schema.referralCode.ambassador, label: schema.referralCode.label, createdAt: schema.referralCode.createdAt, name: schema.user.name, email: schema.user.email })
    .from(schema.referralCode)
    .leftJoin(schema.user, eq(schema.user.id, schema.referralCode.userId));
  const agg = await db
    .select({
      referrerId: schema.referral.referrerId,
      signups: count(),
      subscribers: sql<number>`count(*) filter (where ${schema.entitlement.stripeSubscriptionId} is not null and ${schema.entitlement.status} in ('active','past_due'))::int`,
      months: sql<number>`count(*) filter (where ${schema.referral.reward} in ('credit','trial'))::int`,
    })
    .from(schema.referral)
    .leftJoin(schema.entitlement, eq(schema.entitlement.userId, schema.referral.referredId))
    .where(isNotNull(schema.referral.referrerId))
    .groupBy(schema.referral.referrerId);
  const by = new Map(agg.map((a) => [a.referrerId, a]));
  return codes
    .map((c) => ({ ...c, signups: Number(by.get(c.userId)?.signups ?? 0), subscribers: Number(by.get(c.userId)?.subscribers ?? 0), months: Number(by.get(c.userId)?.months ?? 0) }))
    .sort((a, b) => Number(b.ambassador) - Number(a.ambassador) || b.signups - a.signups || a.code.localeCompare(b.code));
}

/** Admin : pose un code personnalisé (ambassadrice). Renvoie une erreur lisible si le code est pris ou invalide. */
export async function setReferralCode(db: Db, userId: string, o: { code: string; ambassador: boolean; label?: string | null }): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  const code = normalizeReferralCode(o.code);
  if (!code) return { ok: false, error: 'Code invalide : 3 à 32 caractères, minuscules, chiffres et tirets.' };
  if (isReservedCode(code)) return { ok: false, error: 'Ce code est réservé.' };
  const [taken] = await db.select({ userId: schema.referralCode.userId }).from(schema.referralCode).where(eq(schema.referralCode.code, code));
  if (taken && taken.userId !== userId) return { ok: false, error: 'Ce code est déjà utilisé par un autre compte.' };
  const label = o.label?.trim().slice(0, 120) || null;
  await db.insert(schema.referralCode).values({ userId, code, ambassador: o.ambassador, label })
    .onConflictDoUpdate({ target: schema.referralCode.userId, set: { code, ambassador: o.ambassador, label } });
  return { ok: true, code };
}

/** Lien parrainé vers le site, avec la surface d'origine (`utm_source`). */
export function referralUrl(webUrl: string, code: string | null | undefined, source: string, path = '/') {
  const u = new URL(path, webUrl.replace(/\/$/, '') + '/');
  if (code) u.searchParams.set('ref', code);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', 'referral');
  return u.toString();
}

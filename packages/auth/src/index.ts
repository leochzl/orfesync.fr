import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, twoFactor } from 'better-auth/plugins';
import { createDb, schema, startPendingTrial } from '@orfesync/db-server';
import { emailHtml, sendEmail } from './email';
import { notifyPasswordChanged, notifySignIn } from './notify';

/** Routes Better Auth qui modifient le mot de passe d'un compte existant (hook `account.update.after`). */
const PASSWORD_PATHS = new Set(['/change-password', '/set-password', '/admin/set-user-password']);

export interface AuthOptions {
  appUrl: string;
  /** Préfixe des cookies : l'admin a ses propres cookies (host-only), séparés de l'app. */
  cookiePrefix?: string;
  crossSubDomain?: boolean;
  allowSignUp?: boolean;
  /** App uniquement : démarre l'essai « en attente » à la première connexion. */
  startTrialOnSignIn?: boolean;
  /** Admin uniquement : active le plugin 2FA TOTP (obligatoire pour entrer dans l'admin). */
  twoFactor?: boolean;
}

export function createAuth(o: AuthOptions) {
  const db = createDb(process.env.DATABASE_URL!);
  const prod = process.env.NODE_ENV === 'production';
  return betterAuth({
    appName: 'OrfèSync',
    baseURL: o.appUrl,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      disableSignUp: !o.allowSignUp,
      // Réinitialisation par e-mail : `updatePassword` passe par un updateMany (le hook account.update.after ne reçoit pas le compte).
      onPasswordReset: async ({ user }) => {
        await notifyPasswordChanged(db, user.id).catch(() => {});
      },
      sendResetPassword: async ({ user, url }) => {
        await sendEmail({
          to: user.email,
          subject: 'Réinitialiser votre mot de passe OrfèSync',
          text: `Bonjour,\n\nPour choisir un nouveau mot de passe : ${url}\n\nSi vous n’avez rien demandé, ignorez cet e-mail.`,
          html: emailHtml('Nouveau mot de passe', ['Vous avez demandé à réinitialiser votre mot de passe OrfèSync.', 'Si vous n’avez rien demandé, ignorez cet e-mail : votre mot de passe actuel reste valable.'], { label: 'Choisir un nouveau mot de passe', url }),
        });
      },
    },
    // APP_EXTRA_ORIGINS : adresses supplémentaires de l'app (ex. Tailscale HTTPS pour tester sur iPad)
    trustedOrigins: [o.appUrl, process.env.NEXT_PUBLIC_WEB_URL ?? '', process.env.NEXT_PUBLIC_APP_URL ?? '', process.env.NEXT_PUBLIC_ADMIN_URL ?? '', ...(process.env.APP_EXTRA_ORIGINS ?? '').split(',').map((s) => s.trim())].filter(Boolean),
    advanced: {
      useSecureCookies: prod,
      cookiePrefix: o.cookiePrefix ?? 'orfesync',
      // Cookie partagé sur *.orfesync.fr seulement quand l'app y est servie (pas sur *.workers.dev, suffixe public).
      crossSubDomainCookies: prod && o.crossSubDomain && /(^|\.)orfesync\.fr$/.test(new URL(o.appUrl).hostname) ? { enabled: true, domain: 'orfesync.fr' } : undefined,
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, window: 60, max: 30 },
    plugins: [
      admin({ defaultRole: 'user', adminRoles: ['admin'] }),
      ...(o.twoFactor ? [twoFactor({ issuer: 'OrfèSync Admin', backupCodeOptions: { amount: 8 } })] : []),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (u) => {
            const isAdmin = !!process.env.SUPERADMIN_EMAIL && u.email.toLowerCase() === process.env.SUPERADMIN_EMAIL.toLowerCase();
            return { data: { ...u, role: isAdmin ? 'admin' : 'user' } };
          },
        },
      },
      // E-mails de sécurité — ne lèvent jamais d'exception.
      session: {
        create: {
          after: async (s) => {
            if (o.startTrialOnSignIn) await startPendingTrial(db, s.userId).catch((e) => console.error('[auth:start_trial]', e));
            await notifySignIn(db, s).catch(() => {});
          },
        },
      },
      account: {
        update: {
          after: async (acc, ctx) => {
            try {
              if (!acc || typeof acc !== 'object' || typeof acc.userId !== 'string' || !ctx?.path || !PASSWORD_PATHS.has(ctx.path)) return;
              await notifyPasswordChanged(db, acc.userId);
            } catch (e) {
              console.error('[auth:password_changed]', e);
            }
          },
        },
      },
    },
  });
}
export type Auth = ReturnType<typeof createAuth>;
export { sendEmail, emailHtml };

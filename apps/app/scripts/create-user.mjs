// Usage : pnpm --filter @orfesync/app create-user <email> <mot de passe> [prénom] [nom]
// Crée directement un compte (même effet qu'une invitation acceptée) : utilisateur, mot de passe, essai de 30 jours.
// Outil de développement : à utiliser sur la base de dev uniquement.
import { config } from 'dotenv';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
config({ path: new URL('../../../.env.local', import.meta.url).pathname });
const [rawEmail, password, firstName = 'Atelier', lastName = ''] = process.argv.slice(2);
if (!rawEmail || !password) { console.error('Usage : create-user <email> <mot de passe> [prénom] [nom]'); process.exit(1); }
if (password.length < 10) { console.error('Mot de passe trop court (10 caractères minimum).'); process.exit(1); }
const email = rawEmail.trim().toLowerCase();
const c = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL });
await c.connect();
const { rows } = await c.query('select id from "user" where lower(email)=$1', [email]);
if (rows[0]) { console.error(`Un compte existe déjà pour ${email}.`); await c.end(); process.exit(1); }
const userId = randomUUID();
const role = email === (process.env.SUPERADMIN_EMAIL ?? '').trim().toLowerCase() ? 'admin' : 'user';
await c.query('begin');
await c.query('insert into "user" (id, email, name, email_verified, role, created_at, updated_at) values ($1,$2,$3,true,$4,now(),now())', [userId, email, `${firstName} ${lastName}`.trim(), role]);
await c.query('insert into account (id, account_id, provider_id, user_id, password, created_at, updated_at) values ($1,$2,$3,$4,$5,now(),now())', [randomUUID(), userId, 'credential', userId, await hashPassword(password)]);
await c.query("insert into entitlement (user_id, status, trial_ends_at) values ($1,'trialing',$2) on conflict do nothing", [userId, new Date(Date.now() + 30 * 864e5)]);
await c.query('commit');
console.log(`Compte créé : ${email} (rôle ${role}, essai de 30 jours).\nConnexion : ${process.env.NEXT_PUBLIC_APP_URL}/login`);
await c.end();

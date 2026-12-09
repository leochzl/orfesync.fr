// Usage : pnpm --filter @orfesync/app invite prenom.nom@exemple.fr "Prénom" "Nom"
// Crée (ou approuve) une demande d'essai et affiche le lien d'invitation — en attendant l'écran admin.
import { config } from 'dotenv';
import pg from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
config({ path: new URL('../../../.env.local', import.meta.url).pathname });
const [email, firstName = 'Atelier', lastName = ''] = process.argv.slice(2);
if (!email) { console.error('Usage : invite <email> [prénom] [nom]'); process.exit(1); }
const c = new pg.Client({ connectionString: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL });
await c.connect();
const token = randomBytes(24).toString('base64url');
const exp = new Date(Date.now() + 7 * 864e5);
const { rows } = await c.query('select id from trial_request where lower(email)=lower($1) order by created_at desc limit 1', [email]);
if (rows[0]) await c.query("update trial_request set status='approved', invite_token=$1, invite_expires_at=$2, reviewed_at=now() where id=$3", [token, exp, rows[0].id]);
else await c.query("insert into trial_request (id,email,first_name,last_name,practice_type,status,invite_token,invite_expires_at) values ($1,$2,$3,$4,'titulaire','approved',$5,$6)", [randomUUID(), email, firstName, lastName, token, exp]);
console.log(`\nLien d'invitation (valable 7 jours) :\n${process.env.NEXT_PUBLIC_APP_URL}/invitation?token=${token}\n`);
await c.end();
